import { useMemo, useState } from 'react';
import { parseHallConfig, parseWeights, type Guest } from '@vivaha/shared';
import hallYaml from '../../../config/hall.config.yaml?raw';
import weightsYaml from '../../../config/weights.yaml?raw';
import demoEvent from '../../../data/demo-event.json';
import type { PublicSeatResponse } from './api/types';
import { vivahaActions } from './state/actions';
import { useVivahaStore } from './state/store';
import { GuestSharePage } from './ui/GuestSharePage';
import { HomePage } from './ui/HomePage';
import { OrganizerWorkspace } from './ui/OrganizerWorkspace';
import { parseShareGuestHash } from './ui/seatTelemetry';

const hallConfig = parseHallConfig(hallYaml);
const weightsConfig = parseWeights(weightsYaml);

function parsePublicShareToken(): string | null {
  if (typeof window === 'undefined') return null;
  const pathMatch = /^\/seat\/([^/]+)\/?$/.exec(window.location.pathname);
  if (pathMatch) return decodeURIComponent(pathMatch[1]);
  const queryToken = new URLSearchParams(window.location.search).get('share');
  return queryToken?.trim() || null;
}

export function App({ initialWorkspace = false }: { initialWorkspace?: boolean }): JSX.Element {
  const publicToken = useMemo(() => parsePublicShareToken(), []);
  const [sampleGuestSeat, setSampleGuestSeat] = useState<PublicSeatResponse | null>(null);
  const [initialLateRsvpOpen, setInitialLateRsvpOpen] = useState(false);
  const [workspaceOpen, setWorkspaceOpen] = useState<boolean>(() => {
    if (initialWorkspace) return true;
    if (typeof window === 'undefined') return false;
    const hash = parseShareGuestHash(window.location.hash);
    const qs = new URLSearchParams(window.location.search).get('workspace');
    return Boolean(hash || qs === '1');
  });

  if (publicToken) {
    return <GuestSharePage token={publicToken} hallConfig={hallConfig} weights={weightsConfig} />;
  }

  if (sampleGuestSeat) {
    return (
      <GuestSharePage
        token={`sample-${sampleGuestSeat.tableId}-s${sampleGuestSeat.seatIndex}`}
        hallConfig={hallConfig}
        weights={weightsConfig}
        initialSeat={sampleGuestSeat}
      />
    );
  }

  if (!workspaceOpen) {
    return (
      <HomePage
        hallConfig={hallConfig}
        weights={weightsConfig}
        demoGuests={(demoEvent as { guests: Guest[] }).guests}
        onOpenDemo={(preSolvedPlan, opts) => {
          const demoList = (demoEvent as { guests: Guest[] }).guests;
          if (Object.keys(useVivahaStore.getState().guests).length === 0) {
            vivahaActions.loadGuestRecords(demoList);
          }
          vivahaActions.setPlan(preSolvedPlan);
          setInitialLateRsvpOpen(Boolean(opts?.openLateRsvp));
          setWorkspaceOpen(true);
        }}
        onOpenSampleGuest={(sample) => setSampleGuestSeat(sample)}
      />
    );
  }
  return <OrganizerWorkspace initialLateRsvpOpen={initialLateRsvpOpen} />;
}
