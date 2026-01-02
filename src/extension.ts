import * as vscode from 'vscode';
import { CheckpointManager } from './checkpointManager';
import { CheckpointsTreeProvider } from './checkpointsTreeProvider';
import { GitService } from './gitService';

export function activate(context: vscode.ExtensionContext) {
    console.log('Code Rewind extension is now active!');

    // Initialize services
    const gitService = new GitService();
    const checkpointManager = new CheckpointManager(context, gitService);
    const treeProvider = new CheckpointsTreeProvider(checkpointManager, gitService);

    // Register tree view
    const treeView = vscode.window.createTreeView('safetyCheckpointsView', {
        treeDataProvider: treeProvider,
        showCollapseAll: true
    });

    // Register commands
    context.subscriptions.push(
        vscode.commands.registerCommand('safetyCheckpoints.createCheckpoint', async () => {
            await createCheckpoint(checkpointManager, treeProvider);
        }),

        vscode.commands.registerCommand('safetyCheckpoints.restoreCheckpoint', async (item) => {
            await restoreCheckpoint(checkpointManager, treeProvider, item);
        }),

        vscode.commands.registerCommand('safetyCheckpoints.deleteCheckpoint', async (item) => {
            await deleteCheckpoint(checkpointManager, treeProvider, item);
        }),

        vscode.commands.registerCommand('safetyCheckpoints.previewDiff', async (item) => {
            await previewDiff(checkpointManager, item);
        }),

        vscode.commands.registerCommand('codeRewind.showFileDiff', async (item) => {
            await showFileDiff(gitService, item);
        }),

        vscode.commands.registerCommand('codeRewind.discardFileChanges', async (item) => {
            await discardFileChanges(gitService, item);
        }),

        vscode.commands.registerCommand('safetyCheckpoints.refreshView', () => {
            treeProvider.refresh();
        }),

        treeView
    );

    // Watch for file changes and refresh tree
    const fileWatcher = vscode.workspace.createFileSystemWatcher('**/*');
    context.subscriptions.push(
        fileWatcher.onDidChange(() => treeProvider.refresh()),
        fileWatcher.onDidCreate(() => treeProvider.refresh()),
        fileWatcher.onDidDelete(() => treeProvider.refresh()),
        fileWatcher
    );

    // Auto-checkpoint on large paste
    setupAutoCheckpoint(context, checkpointManager, treeProvider);
}

async function createCheckpoint(manager: CheckpointManager, treeProvider: CheckpointsTreeProvider) {
    const label = await vscode.window.showInputBox({
        prompt: 'Enter a label for this checkpoint (optional)',
        placeHolder: 'Working state, Stable version, Before experiment...'
    });

    if (label === undefined) {
        return; // User cancelled
    }

    const editor = vscode.window.activeTextEditor;
    const file = editor?.document.uri.fsPath;
    const line = editor?.selection.active.line;

    try {
        await manager.createCheckpoint(label || 'Checkpoint', file, line);
        treeProvider.refresh();
        vscode.window.showInformationMessage(`✓ Checkpoint created: ${label || 'Checkpoint'}`);
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to create checkpoint: ${error}`);
    }
}

async function restoreCheckpoint(
    manager: CheckpointManager,
    treeProvider: CheckpointsTreeProvider,
    item: any
) {
    if (!item || !item.checkpoint) {
        vscode.window.showErrorMessage('No checkpoint selected');
        return;
    }

    const config = vscode.workspace.getConfiguration('safetyCheckpoints');
    const confirmBeforeRestore = config.get<boolean>('confirmBeforeRestore', true);
    const createFallback = config.get<boolean>('createFallbackCheckpoint', true);

    if (confirmBeforeRestore) {
        const choice = await vscode.window.showWarningMessage(
            `Restore checkpoint "${item.checkpoint.label}"?\n\nThis will replace your current workspace with the checkpoint state.`,
            { modal: true },
            'Restore'
        );

        if (choice !== 'Restore') {
            return;
        }
    }

    try {
        // Create fallback checkpoint before restoring
        if (createFallback) {
            await manager.createCheckpoint('Auto-fallback before restore');
        }

        await manager.restoreCheckpoint(item.checkpoint.id);
        treeProvider.refresh();
        vscode.window.showInformationMessage(`✓ Restored checkpoint: ${item.checkpoint.label}`);
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to restore checkpoint: ${error}`);
    }
}

async function deleteCheckpoint(
    manager: CheckpointManager,
    treeProvider: CheckpointsTreeProvider,
    item: any
) {
    if (!item || !item.checkpoint) {
        vscode.window.showErrorMessage('No checkpoint selected');
        return;
    }

    const choice = await vscode.window.showWarningMessage(
        `Delete checkpoint "${item.checkpoint.label}"?`,
        { modal: true },
        'Delete'
    );

    if (choice !== 'Delete') {
        return;
    }

    try {
        await manager.deleteCheckpoint(item.checkpoint.id);
        treeProvider.refresh();
        vscode.window.showInformationMessage(`✓ Deleted checkpoint: ${item.checkpoint.label}`);
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to delete checkpoint: ${error}`);
    }
}

async function previewDiff(manager: CheckpointManager, item: any) {
    if (!item || !item.checkpoint) {
        vscode.window.showErrorMessage('No checkpoint selected');
        return;
    }

    try {
        await manager.previewDiff(item.checkpoint.id);
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to preview diff: ${error}`);
    }
}

async function showFileDiff(gitService: GitService, item: any) {
    if (!item || !item.fileChange || !item.checkpoint) {
        vscode.window.showErrorMessage('No file selected');
        return;
    }

    try {
        await gitService.showFileDiff(item.checkpoint.commit, item.fileChange.path);
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to show diff: ${error}`);
    }
}

async function discardFileChanges(gitService: GitService, item: any) {
    if (!item || !item.fileChange || !item.checkpoint) {
        vscode.window.showErrorMessage('No file selected');
        return;
    }

    const fileName = item.fileChange.path;
    const choice = await vscode.window.showWarningMessage(
        `Discard current changes to "${fileName}"?\n\nThis will restore the file from the checkpoint.`,
        { modal: true },
        'Discard Changes'
    );

    if (choice !== 'Discard Changes') {
        return;
    }

    try {
        await gitService.restoreFileFromCommit(item.checkpoint.commit, item.fileChange.path);
        vscode.window.showInformationMessage(`✓ Restored ${fileName} from checkpoint`);
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to restore file: ${error}`);
    }
}



function setupAutoCheckpoint(
    context: vscode.ExtensionContext,
    manager: CheckpointManager,
    treeProvider: CheckpointsTreeProvider
) {
    let lastChangeTime = Date.now();
    let lastContent = '';

    context.subscriptions.push(
        vscode.workspace.onDidChangeTextDocument(async (event) => {
            const config = vscode.workspace.getConfiguration('safetyCheckpoints');
            const autoCheckpoint = config.get<boolean>('autoCheckpointOnLargePaste', true);
            const threshold = config.get<number>('autoCheckpointThreshold', 100);

            if (!autoCheckpoint) {
                return;
            }

            const now = Date.now();
            const timeDiff = now - lastChangeTime;
            lastChangeTime = now;

            // Detect paste (large change in short time)
            if (timeDiff < 500 && event.contentChanges.length > 0) {
                const change = event.contentChanges[0];
                const newLines = change.text.split('\n').length;

                if (newLines >= threshold) {
                    try {
                        await manager.createCheckpoint('Auto: Before large paste');
                        treeProvider.refresh();
                        vscode.window.showInformationMessage(
                            `✓ Auto-checkpoint created (${newLines} lines pasted)`
                        );
                    } catch (error) {
                        console.error('Auto-checkpoint failed:', error);
                    }
                }
            }
        })
    );
}

export function deactivate() { }
