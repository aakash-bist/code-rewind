import * as vscode from 'vscode';
import * as path from 'path';
import { Checkpoint, FileChange } from './types';
import { CheckpointManager } from './checkpointManager';
import { GitService } from './gitService';

type TreeItem = CheckpointTreeItem | CheckpointGroupItem | ChangedFileTreeItem;

export class CheckpointsTreeProvider implements vscode.TreeDataProvider<TreeItem> {
    private _onDidChangeTreeData = new vscode.EventEmitter<TreeItem | undefined | null>();
    readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

    constructor(
        private checkpointManager: CheckpointManager,
        private gitService: GitService
    ) { }

    refresh(): void {
        this._onDidChangeTreeData.fire(undefined);
    }

    getTreeItem(element: TreeItem): vscode.TreeItem {
        return element;
    }

    async getChildren(element?: TreeItem): Promise<TreeItem[]> {
        // If expanding a checkpoint, show its changed files
        if (element instanceof CheckpointTreeItem) {
            return await this.getChangedFilesForCheckpoint(element.checkpoint);
        }

        // Root level - show checkpoint groups
        if (!element) {
            const checkpoints = this.checkpointManager.getCheckpoints();

            if (checkpoints.length === 0) {
                return [];
            }

            // Group by date
            const today: Checkpoint[] = [];
            const yesterday: Checkpoint[] = [];
            const older: Checkpoint[] = [];

            const now = Date.now();
            const oneDayMs = 24 * 60 * 60 * 1000;

            for (const cp of checkpoints) {
                const age = now - cp.createdAt;
                if (age < oneDayMs) {
                    today.push(cp);
                } else if (age < 2 * oneDayMs) {
                    yesterday.push(cp);
                } else {
                    older.push(cp);
                }
            }

            const items: TreeItem[] = [];

            if (today.length > 0) {
                items.push(new CheckpointGroupItem('Today', today.length));
                items.push(...today.map(cp => new CheckpointTreeItem(cp)));
            }

            if (yesterday.length > 0) {
                items.push(new CheckpointGroupItem('Yesterday', yesterday.length));
                items.push(...yesterday.map(cp => new CheckpointTreeItem(cp)));
            }

            if (older.length > 0) {
                items.push(new CheckpointGroupItem('Older', older.length));
                items.push(...older.map(cp => new CheckpointTreeItem(cp)));
            }

            return items;
        }

        return [];
    }

    private async getChangedFilesForCheckpoint(checkpoint: Checkpoint): Promise<ChangedFileTreeItem[]> {
        try {
            const changes = await this.gitService.getChangedFiles(checkpoint.commit);
            return changes.map(change => new ChangedFileTreeItem(change, checkpoint));
        } catch (error) {
            console.error('Failed to get changed files:', error);
            return [];
        }
    }
}

class CheckpointTreeItem extends vscode.TreeItem {
    constructor(public readonly checkpoint: Checkpoint) {
        // Make checkpoints expandable
        super(checkpoint.label, vscode.TreeItemCollapsibleState.Collapsed);

        this.contextValue = 'checkpoint';
        this.tooltip = this.createTooltip();
        this.description = this.createDescription();
        this.iconPath = new vscode.ThemeIcon('bookmark');
    }

    private createTooltip(): string {
        const date = new Date(this.checkpoint.createdAt);
        const dateStr = date.toLocaleString();

        let tooltip = `${this.checkpoint.label}\n\nCreated: ${dateStr}\nCommit: ${this.checkpoint.commit.substring(0, 8)}`;

        if (this.checkpoint.file) {
            const fileName = path.basename(this.checkpoint.file);
            tooltip += `\n\nFile: ${fileName}`;
            if (this.checkpoint.line !== undefined) {
                tooltip += `:${this.checkpoint.line + 1}`;
            }
        }

        tooltip += '\n\nClick to expand and see changed files';

        return tooltip;
    }

    private createDescription(): string {
        const date = new Date(this.checkpoint.createdAt);
        const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        if (this.checkpoint.file) {
            const fileName = path.basename(this.checkpoint.file);
            return `${timeStr} • ${fileName}`;
        }

        return timeStr;
    }
}

class ChangedFileTreeItem extends vscode.TreeItem {
    constructor(
        public readonly fileChange: FileChange,
        public readonly checkpoint: Checkpoint
    ) {
        super(path.basename(fileChange.path), vscode.TreeItemCollapsibleState.None);

        this.contextValue = 'changedFile';
        this.tooltip = this.createTooltip();
        this.description = this.createDescription();
        this.iconPath = this.getIcon();
        this.resourceUri = vscode.Uri.file(fileChange.path);

        // Make the item clickable to show diff
        this.command = {
            command: 'codeRewind.showFileDiff',
            title: 'Show Diff',
            arguments: [this]
        };
    }

    private createTooltip(): string {
        const stats = this.getStatsString();
        return `${this.fileChange.path}\n\nStatus: ${this.fileChange.status}\n${stats}\n\nClick to preview diff`;
    }

    private createDescription(): string {
        const { additions, deletions, status } = this.fileChange;

        if (status === 'deleted') {
            return 'deleted';
        } else if (status === 'added') {
            return '+' + additions;
        } else {
            return '+' + additions + ' -' + deletions;
        }
    }

    private getStatsString(): string {
        const { additions, deletions, status } = this.fileChange;

        if (status === 'deleted') {
            return `deleted`;
        } else if (status === 'added') {
            return `+${additions} lines`;
        } else {
            return `+${additions} -${deletions}`;
        }
    }

    private getIcon(): vscode.ThemeIcon | vscode.Uri {
        // Use file URI to get the proper file extension icon from the theme
        // VSCode will automatically use the correct icon based on file extension
        return vscode.ThemeIcon.File;
    }
}

class CheckpointGroupItem extends vscode.TreeItem {
    constructor(label: string, count: number) {
        super(label, vscode.TreeItemCollapsibleState.None);

        this.contextValue = 'group';
        this.description = `${count} checkpoint${count !== 1 ? 's' : ''}`;
        this.iconPath = new vscode.ThemeIcon('calendar');
    }
}
