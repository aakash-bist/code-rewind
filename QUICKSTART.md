# Code Rewind - Quick Start Guide

## What is Code Rewind?

Code Rewind creates **lightweight restore points** for your code without modifying your Git history or working files. Perfect for experimenting with LLM-generated code or trying risky refactors.

## Installation

### For Development/Testing

1. Clone or navigate to this directory
2. Install dependencies:
   ```bash
   npm install
   ```
3. Press `F5` in VSCode to launch the Extension Development Host

### For Production Use

1. Package the extension:
   ```bash
   npm run package
   ```
2. Install the `.vsix` file:
   - VSCode → Extensions → `...` menu → Install from VSIX

## Quick Start

### 1. Create Your First Checkpoint

**Method 1: Command Palette**
- Press `Ctrl+Shift+P` (or `Cmd+Shift+P` on Mac)
- Type "Create Checkpoint"
- Enter a label (e.g., "Before refactor")

**Method 2: Activity Bar**
- Click the shield icon in the Activity Bar
- Click the bookmark icon in the Code Rewind panel
- Enter a label

### 2. Make Changes

Edit your code freely! The checkpoint is saved and won't be affected.

### 3. Restore if Needed

- Open the Code Rewind panel (shield icon)
- Find your checkpoint
- Click the history icon (↻) to restore
- Confirm the restoration

## Key Features

### 🎯 Create Checkpoints
- **No Git pollution** - Creates invisible "ghost commits"
- **No file changes** - Your working tree stays untouched
- **Tracks context** - Remembers file and cursor position

### 🔄 One-Click Restore
- **Instant rollback** to any checkpoint
- **Safety first** - Confirmation dialog before restore
- **Auto-fallback** - Creates backup before restoring

### 👁️ Preview Differences
- **See what changed** before restoring
- **File-by-file diff** in VSCode's diff editor
- **Change summary** with stats

### 🤖 Auto-Checkpoint
- **Large paste detection** - Auto-saves before big changes
- **Configurable threshold** - Default: 100 lines
- **Smart notifications** - Shows line count

## UI Overview

### Code Rewind Panel

```
📅 Today (2 checkpoints)
  📌 Before LLM refactor          10:30 AM • main.ts
  📌 Working state                09:15 AM

📅 Yesterday (1 checkpoint)
  📌 Before API rewrite           4:45 PM • api.ts
```

### Checkpoint Actions

- **↻ Restore** - Revert to this checkpoint
- **⎄ Diff** - Preview changes
- **🗑️ Delete** - Remove checkpoint

## Settings

Access via: `Settings → Extensions → Code Rewind`

| Setting | Default | Description |
|---------|---------|-------------|
| Auto-checkpoint on large paste | ✓ | Create checkpoint automatically |
| Auto-checkpoint threshold | 100 | Lines needed to trigger |
| Confirm before restore | ✓ | Show confirmation dialog |
| Create fallback checkpoint | ✓ | Backup before restore |

## Tips & Tricks

### 💡 Best Practices

1. **Before LLM changes** - Create checkpoint before accepting AI suggestions
2. **Before refactors** - Save state before major code changes
3. **Experiment freely** - Try multiple approaches, restore the best one
4. **Label clearly** - Use descriptive names like "Before auth refactor"

### ⚡ Workflow Example

```
1. Create checkpoint: "Stable state"
2. Accept LLM suggestion
3. Test the changes
4. If broken → Restore checkpoint
5. If good → Create new checkpoint: "After LLM fix"
```

### 🎨 Use Cases

- **LLM experimentation** - Try AI suggestions safely
- **Refactoring** - Major code restructuring
- **Bug hunting** - Test multiple fixes
- **Learning** - Experiment without fear
- **Pair programming** - Quick rollback points

## Troubleshooting

### "Not a git repository"
**Solution:** Initialize Git in your workspace:
```bash
git init
```

### Checkpoint not appearing
**Solution:** Click the refresh icon in the Code Rewind panel

### Restore not working
**Solution:** Ensure you have no merge conflicts or locked files

## How It Works

Code Rewind uses Git's internal object database to create "ghost commits":

1. **Stages** all files (including untracked)
2. **Creates** a commit object without moving HEAD
3. **Resets** staging area (working tree unchanged)
4. **Stores** commit hash for later restoration

This gives you perfect snapshots without Git complexity!

## Next Steps

- Read [DEVELOPMENT.md](file:///home/aakash/ANTIGRAVITY/apps/code-rewind/DEVELOPMENT.md) for technical details
- Check [README.md](file:///home/aakash/ANTIGRAVITY/apps/code-rewind/README.md) for full documentation
- Explore the source code in `src/`

## Support

Found a bug or have a feature request? Open an issue on GitHub!

---

**Happy experimenting! 🚀**
