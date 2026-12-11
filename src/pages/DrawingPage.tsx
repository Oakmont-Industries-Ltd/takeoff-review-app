import { useJob } from '../store';
import { useWide } from '../lib/useWide';
import { DrawingViewer } from '../components/DrawingViewer';
import { FlagPanel } from '../components/FlagPanel';

export function DrawingPage() {
  const { selection } = useJob();
  const wide = useWide();
  return (
    <div className={`drawing-layout${selection.flagId && wide ? ' has-panel' : ''}`}>
      <div className="drawing-main">
        <DrawingViewer />
      </div>
      {selection.flagId && (
        <div className={wide ? 'panel-col' : 'panel-overlay'}>
          <FlagPanel showDrawingLink={false} />
        </div>
      )}
    </div>
  );
}
