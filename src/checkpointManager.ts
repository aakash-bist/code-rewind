import * as vscode from 'vscode';
import { Checkpoint } from './types';
import { GitService } from './gitService';

export class CheckpointManager {
    private checkpoints: Checkpoint[] = [];
    private context: vscode.ExtensionContext;
    private gitService: GitService;

    constructor(context: vscode.ExtensionContext, gitService: GitService) {
        this.context = context;
        this.gitService = gitService;
        this.loadCheckpoints();
    }

    private async loadCheckpoints(): Promise<void> {
        const stored = this.context.workspaceState.get<Checkpoint[]>('checkpoints', []);
        this.checkpoints = stored;
    }

    private async saveCheckpoints(): Promise<void> {
        await this.context.workspaceState.update('checkpoints', this.checkpoints);
    }

    async createCheckpoint(label: string, file?: string, line?: number): Promise<Checkpoint> {
        // Check if git repository exists
        const isGitRepo = await this.gitService.isGitRepository();
        if (!isGitRepo) {
            throw new Error('Not a git repository. Please initialize git first.');
        }

        // Create ghost commit
        const commitHash = await this.gitService.createGhostCommit(
            `[Code Rewind] ${label}`
        );

        const checkpoint: Checkpoint = {
            id: this.generateId(),
            commit: commitHash,
            label,
            createdAt: Date.now(),
            file,
            line
        };

        this.checkpoints.unshift(checkpoint); // Add to beginning
        await this.saveCheckpoints();

        return checkpoint;
    }

    async restoreCheckpoint(id: string): Promise<void> {
        const checkpoint = this.checkpoints.find(cp => cp.id === id);
        if (!checkpoint) {
            throw new Error('Checkpoint not found');
        }

        await this.gitService.restoreFromCommit(checkpoint.commit);

        // Reload all open files
        await vscode.commands.executeCommand('workbench.action.reloadWindow');
    }

    async deleteCheckpoint(id: string): Promise<void> {
        const index = this.checkpoints.findIndex(cp => cp.id === id);
        if (index === -1) {
            throw new Error('Checkpoint not found');
        }

        const checkpoint = this.checkpoints[index];

        // Remove from list
        this.checkpoints.splice(index, 1);
        await this.saveCheckpoints();

        // Note: The actual git commit will be garbage collected later
        try {
            await this.gitService.deleteCommit(checkpoint.commit);
        } catch (error) {
            console.warn('Could not delete git commit:', error);
        }
    }

    async previewDiff(id: string): Promise<void> {
        const checkpoint = this.checkpoints.find(cp => cp.id === id);
        if (!checkpoint) {
            throw new Error('Checkpoint not found');
        }

        await this.gitService.showDiff(checkpoint.commit);
    }

    getCheckpoints(): Checkpoint[] {
        return [...this.checkpoints]; // Return copy
    }

    getCheckpoint(id: string): Checkpoint | undefined {
        return this.checkpoints.find(cp => cp.id === id);
    }

    private generateId(): string {
        return `cp_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }
}
