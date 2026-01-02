import * as vscode from 'vscode';
import * as cp from 'child_process';
import * as path from 'path';
import { promisify } from 'util';

const exec = promisify(cp.exec);

class CheckpointContentProvider implements vscode.TextDocumentContentProvider {
    constructor(private content: string) { }

    provideTextDocumentContent(uri: vscode.Uri): string {
        return this.content;
    }
}


export class GitService {
    private workspaceRoot: string | undefined;

    constructor() {
        this.workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    }

    private async execGit(command: string): Promise<string> {
        if (!this.workspaceRoot) {
            throw new Error('No workspace folder open');
        }

        try {
            const { stdout, stderr } = await exec(`git ${command}`, {
                cwd: this.workspaceRoot,
                maxBuffer: 10 * 1024 * 1024 // 10MB buffer
            });

            if (stderr && !stderr.includes('warning')) {
                console.warn('Git stderr:', stderr);
            }

            return stdout.trim();
        } catch (error: any) {
            throw new Error(`Git command failed: ${error.message}`);
        }
    }

    async isGitRepository(): Promise<boolean> {
        try {
            await this.execGit('rev-parse --git-dir');
            return true;
        } catch {
            return false;
        }
    }

    async hasUncommittedChanges(): Promise<boolean> {
        const status = await this.execGit('status --porcelain');
        return status.length > 0;
    }

    async createGhostCommit(message: string): Promise<string> {
        // Stage all changes (including untracked files)
        await this.execGit('add -A');

        // Create a temporary index
        const tempIndex = path.join(this.workspaceRoot!, '.git', 'CHECKPOINT_INDEX');

        // Write tree from current index
        const treeHash = await this.execGit('write-tree');

        // Get current HEAD (if exists)
        let parentCommit = '';
        try {
            parentCommit = await this.execGit('rev-parse HEAD');
        } catch {
            // No commits yet, that's okay
        }

        // Create commit object (detached, doesn't move HEAD)
        const commitArgs = parentCommit
            ? `commit-tree ${treeHash} -p ${parentCommit} -m "${message}"`
            : `commit-tree ${treeHash} -m "${message}"`;

        const commitHash = await this.execGit(commitArgs);

        // Reset index to HEAD (undo the staging)
        try {
            await this.execGit('reset HEAD');
        } catch {
            // If no HEAD, clear the index
            await this.execGit('rm --cached -r .');
        }

        return commitHash;
    }

    async restoreFromCommit(commitHash: string): Promise<void> {
        // Checkout files from the commit without moving HEAD
        await this.execGit(`checkout ${commitHash} -- .`);
    }

    async getDiffSummary(commitHash: string): Promise<string> {
        try {
            // Compare commit with current working tree
            return await this.execGit(`diff ${commitHash} --stat`);
        } catch (error) {
            return 'Unable to generate diff summary';
        }
    }

    async showDiff(commitHash: string): Promise<void> {
        if (!this.workspaceRoot) {
            throw new Error('No workspace folder open');
        }

        // Get list of changed files
        const diffFiles = await this.execGit(`diff ${commitHash} --name-only`);
        const files = diffFiles.split('\n').filter(f => f.trim());

        if (files.length === 0) {
            vscode.window.showInformationMessage('No differences found');
            return;
        }

        // Show diff for each file
        for (const file of files.slice(0, 10)) { // Limit to 10 files
            const filePath = path.join(this.workspaceRoot, file);
            const currentUri = vscode.Uri.file(filePath);

            try {
                // Get the file content from the checkpoint commit
                let checkpointContent = '';
                try {
                    checkpointContent = await this.execGit(`show ${commitHash}:${file}`);
                } catch (error) {
                    // File might not exist in checkpoint (new file)
                    checkpointContent = '';
                }

                // Create a virtual URI for the checkpoint version
                const checkpointUri = vscode.Uri.parse(
                    `checkpoint:${file}?${commitHash}`
                ).with({
                    scheme: 'checkpoint',
                    path: filePath,
                    query: commitHash
                });

                // Register a temporary text document content provider
                const provider = new CheckpointContentProvider(checkpointContent);
                const disposable = vscode.workspace.registerTextDocumentContentProvider('checkpoint', provider);

                // Open diff editor
                await vscode.commands.executeCommand(
                    'vscode.diff',
                    checkpointUri,
                    currentUri,
                    `Checkpoint (${commitHash.substring(0, 7)}) ↔ Current: ${path.basename(file)}`
                );

                // Clean up the provider after a delay
                setTimeout(() => disposable.dispose(), 1000);
            } catch (error) {
                console.error(`Failed to show diff for ${file}:`, error);
                vscode.window.showErrorMessage(`Failed to show diff for ${file}: ${error}`);
            }
        }

        if (files.length > 10) {
            vscode.window.showInformationMessage(
                `Showing first 10 of ${files.length} changed files`
            );
        }
    }

    async getChangedFiles(commitHash: string): Promise<import('./types').FileChange[]> {
        if (!this.workspaceRoot) {
            throw new Error('No workspace folder open');
        }

        try {
            // Get list of changed files with status
            const diffOutput = await this.execGit(`diff ${commitHash} --name-status`);
            const lines = diffOutput.split('\n').filter(l => l.trim());

            const changes: import('./types').FileChange[] = [];

            for (const line of lines) {
                const parts = line.split('\t');
                if (parts.length < 2) continue;

                const statusCode = parts[0];
                const filePath = parts[1];

                // Determine status
                let status: 'modified' | 'added' | 'deleted' | 'renamed' = 'modified';
                if (statusCode.startsWith('A')) status = 'added';
                else if (statusCode.startsWith('D')) status = 'deleted';
                else if (statusCode.startsWith('R')) status = 'renamed';
                else if (statusCode.startsWith('M')) status = 'modified';

                // Get change statistics for this file
                let additions = 0;
                let deletions = 0;
                try {
                    const stats = await this.execGit(`diff ${commitHash} --numstat -- "${filePath}"`);
                    const statParts = stats.trim().split(/\s+/);
                    if (statParts.length >= 2) {
                        additions = parseInt(statParts[0]) || 0;
                        deletions = parseInt(statParts[1]) || 0;
                    }
                } catch (error) {
                    // Stats not available for this file
                }

                changes.push({
                    path: filePath,
                    status,
                    additions,
                    deletions
                });
            }

            return changes;
        } catch (error) {
            console.error('Failed to get changed files:', error);
            return [];
        }
    }

    async showFileDiff(commitHash: string, filePath: string): Promise<void> {
        if (!this.workspaceRoot) {
            throw new Error('No workspace folder open');
        }

        const fullPath = path.join(this.workspaceRoot, filePath);
        const currentUri = vscode.Uri.file(fullPath);

        try {
            // Get the file content from the checkpoint commit
            let checkpointContent = '';
            try {
                checkpointContent = await this.execGit(`show ${commitHash}:${filePath}`);
            } catch (error) {
                // File might not exist in checkpoint (new file)
                checkpointContent = '';
            }

            // Create a virtual URI for the checkpoint version
            const checkpointUri = vscode.Uri.parse(
                `checkpoint:${filePath}?${commitHash}`
            ).with({
                scheme: 'checkpoint',
                path: fullPath,
                query: commitHash
            });

            // Register a temporary text document content provider
            const provider = new CheckpointContentProvider(checkpointContent);
            const disposable = vscode.workspace.registerTextDocumentContentProvider('checkpoint', provider);

            // Open diff editor
            await vscode.commands.executeCommand(
                'vscode.diff',
                checkpointUri,
                currentUri,
                `Checkpoint (${commitHash.substring(0, 7)}) ↔ Current: ${path.basename(filePath)}`
            );

            // Clean up the provider after a delay
            setTimeout(() => disposable.dispose(), 1000);
        } catch (error) {
            console.error(`Failed to show diff for ${filePath}:`, error);
            throw error;
        }
    }

    async restoreFileFromCommit(commitHash: string, filePath: string): Promise<void> {
        if (!this.workspaceRoot) {
            throw new Error('No workspace folder open');
        }

        try {
            // Checkout the specific file from the commit
            await this.execGit(`checkout ${commitHash} -- "${filePath}"`);
        } catch (error) {
            console.error(`Failed to restore file ${filePath}:`, error);
            throw new Error(`Failed to restore file: ${error}`);
        }
    }


    async deleteCommit(commitHash: string): Promise<void> {
        // Note: We can't actually delete a commit from Git's object database easily,
        // but we can remove references to it. The commit will be garbage collected eventually.
        // For now, we'll just verify it exists
        try {
            await this.execGit(`cat-file -t ${commitHash}`);
        } catch {
            throw new Error('Commit not found');
        }
    }

    getWorkspaceRoot(): string | undefined {
        return this.workspaceRoot;
    }
}
