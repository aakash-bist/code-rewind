# Change Log

All notable changes to the "Code Rewind" extension will be documented in this file.

## [0.1.0] - 2026-01-02

### Initial Release

#### Features
- ✨ **Create Checkpoints** - Create lightweight restore points without modifying Git history
- 🔄 **One-Click Restore** - Instantly restore your workspace to any checkpoint
- 📁 **Expandable Tree View** - View all changed files when expanding checkpoints
- 📊 **File-Level Diff Preview** - Click any file to preview its diff
- 🎯 **Selective File Restoration** - Discard changes to individual files
- 📈 **Change Statistics** - See additions/deletions for each file
- 🎨 **File Extension Icons** - Proper file icons based on extension
- 🤖 **Auto-Checkpoint** - Automatically create checkpoints on large paste operations
- 🔍 **Smart File Watcher** - Tree view auto-refreshes when files change

#### Technical Details
- Uses Git's internal object database for reliable snapshots
- No Git history pollution - creates "ghost commits"
- Works with all file types including binary files
- Handles renames, deletions, and untracked files

#### Configuration Options
- Auto-checkpoint on large paste (default: enabled)
- Auto-checkpoint threshold (default: 100 lines)
- Confirm before restore (default: enabled)
- Create fallback checkpoint before restore (default: enabled)
