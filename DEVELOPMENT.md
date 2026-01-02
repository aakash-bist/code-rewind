# Code Rewind - VSCode Extension

## Development

### Setup
```bash
npm install
```

### Compile
```bash
npm run compile
```

### Watch mode (for development)
```bash
npm run watch
```

### Run Extension
1. Open this folder in VS Code
2. Press F5 to open a new Extension Development Host window
3. The extension will be activated automatically

### Package Extension
```bash
npm run package
```

This will create a `.vsix` file that can be installed in VS Code.

## Testing

1. Open the Extension Development Host (F5)
2. Open a git repository
3. Try creating checkpoints with the command palette: `Ctrl+Shift+P` → "Create Safety Checkpoint"
4. View checkpoints in the "Code Rewind" panel in the activity bar
5. Test restore, delete, and diff preview features

## Features

- ✅ Create lightweight checkpoints without modifying working tree
- ✅ One-click restore to any checkpoint
- ✅ Preview diffs before restoring
- ✅ Auto-checkpoint on large paste operations
- ✅ Timeline view grouped by date
- ✅ File and line tracking for checkpoints

## Architecture

- `extension.ts` - Main entry point, command registration
- `gitService.ts` - Git operations (ghost commits, restore, diff)
- `checkpointManager.ts` - Checkpoint CRUD operations
- `checkpointsTreeProvider.ts` - UI tree view provider
- `types.ts` - TypeScript interfaces
