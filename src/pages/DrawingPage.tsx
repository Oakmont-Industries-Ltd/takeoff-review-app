import { useJob } from '../store';
import { DrawingViewer } from '../components/DrawingViewer';
import { FlagPanel } from '../components/FlagPanel';

export function DrawingPage() {
  const { selection } = useJob();
  return (
    <div className={`drawing-layout${selection.flagId ? ' has-panel' : ''}`}>
      <div className="drawing-main">
        <DrawingViewer />
      </div>
      {selection.flagId && (
        <div className="panel-col">
          <FlagPanel showDrawingLink={false} />
        </div>
      )}
    </div>
  );
}
