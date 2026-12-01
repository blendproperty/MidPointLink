'use client';

import { useEffect, useState } from 'react';
import { Download, Share2 } from 'lucide-react';

type InstallEvent = Event & { prompt(): Promise<{ outcome: string }> };

export function Install() {
  const [event, setEvent] = useState<InstallEvent>();
  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(console.error);
    function capture(e: Event) {
      e.preventDefault();
      setEvent(e as InstallEvent);
    }
    window.addEventListener('beforeinstallprompt', capture);
    return () => window.removeEventListener('beforeinstallprompt', capture);
  }, []);
  if (!event) return null;
  return <button className="install" onClick={async () => { await event.prompt(); setEvent(undefined); }}>
    <Download size={17} /> Install app
  </button>;
}

export function SharePass({ code, site, start, end }: { code: string; site: string; start: string; end: string }) {
  const [result, setResult] = useState('');
  async function share() {
    const text = `Visitor pass · ${site}\nCode: ${code}\nValid ${start} to ${end} (SAST)`;
    try {
      if (navigator.share) {
        await navigator.share({ text });
      } else {
        await navigator.clipboard.writeText(text);
        setResult('Pass copied');
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setResult('Copy the code shown above to share it.');
    }
  }
  return <><button className="quiet" type="button" onClick={share}><Share2 size={15} /> Share pass</button>
    {result && <small role="status">{result}</small>}</>;
}
