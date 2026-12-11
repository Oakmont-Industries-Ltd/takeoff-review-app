import { useJob } from '../store';

function timeText(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/** The one save control: where Mike's work is saved, and the button for it when the browser needs one. */
export function SaveStatus() {
  const { save, unexported, allowFolderSave, exportChanges } = useJob();
  if (save.mode === 'folder' && save.needsPermission) {
    return (
      <button className="save-btn" onClick={allowFolderSave} title={`Save your work into the job folder "${save.folderName ?? ''}" by itself`}>
        Allow saving to job folder
      </button>
    );
  }
  if (save.mode === 'folder') {
    return (
      <span className="save-status" role="status" title={`Your work is saved as review_progress.json in the job folder "${save.folderName ?? ''}"`}>
        {unexported ? 'Saving to job folder…' : save.savedAt ? `Saved to job folder ${timeText(save.savedAt)}` : 'Saves to job folder by itself'}
      </span>
    );
  }
  return (
    <span className="save-status">
      {save.savedAt && !unexported && <span>Downloaded {timeText(save.savedAt)}</span>}
      <button className="save-btn" onClick={exportChanges} title="Download review_progress.json. Put it in the job folder and it loads by itself next time.">
        Download progress file
      </button>
    </span>
  );
}
