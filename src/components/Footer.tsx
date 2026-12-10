import { CONTRACT_VERSION } from '../lib/schema';

export function Footer() {
  return (
    <footer className="footer">
      <span>Files you open stay on this computer. Nothing is uploaded.</span>
      <span>
        App version {__APP_VERSION__}. Contract version {CONTRACT_VERSION}.
      </span>
    </footer>
  );
}
