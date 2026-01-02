export interface Checkpoint {
    id: string;
    commit: string;
    label: string;
    createdAt: number;
    file?: string;
    line?: number;
}

export interface FileChange {
    path: string;
    status: 'modified' | 'added' | 'deleted' | 'renamed';
    additions: number;
    deletions: number;
}
