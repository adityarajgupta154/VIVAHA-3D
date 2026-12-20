import { useEffect, useRef, useState } from 'react';
import { HomeSection } from './HomeSection';
import { AWS_COPY } from './homeLowerData';

function ConnectorLine(): JSX.Element {
  return (
    <div aria-hidden="true" className="flex items-center justify-center text-maroon">
      <div className="h-4 w-[1.5px] bg-maroon lg:h-[1.5px] lg:w-5" />
    </div>
  );
}

export function HomeAwsSection(): JSX.Element {
  const diagramRef = useRef<HTMLDivElement | null>(null);
  const [activeStages, setActiveStages] = useState<number>(() =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? AWS_COPY.workflowStages.length
      : 0,
  );
  const playedRef = useRef(activeStages === AWS_COPY.workflowStages.length);

  // One-time 2.5s stage replay when diagram enters viewport (DESIGN 6, 10.9, 15)
  useEffect(() => {
    if (playedRef.current || typeof IntersectionObserver === 'undefined') return;
    const node = diagramRef.current;
    if (!node) return;

    const timers: number[] = [];
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting) || playedRef.current) return;
        playedRef.current = true;
        observer.disconnect();
        const total = AWS_COPY.workflowStages.length;
        const stepMs = 2500 / total; // 500ms per stage -> 2.5s total
        for (let i = 1; i <= total; i++) {
          timers.push(window.setTimeout(() => setActiveStages(i), Math.round(i * stepMs)));
        }
      },
      { threshold: 0.3 },
    );

    observer.observe(node);
    return () => {
      observer.disconnect();
      for (const id of timers) window.clearTimeout(id);
    };
  }, []);

  return (
    <HomeSection id="aws" surface="surface">
      <div className="space-y-8">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="type-display-2 text-left">{AWS_COPY.headline}</h2>
            <span className="inline-flex min-h-[24px] items-center rounded-xs bg-blush-mat px-2.5 py-1 text-[13px] font-semibold text-maroon">
              {AWS_COPY.badge}
            </span>
          </div>
          <p className="type-body text-ink-2">{AWS_COPY.body}</p>
        </div>

        <div
          ref={diagramRef}
          aria-label="AWS serverless architecture and Step Functions replay"
          className="flex flex-col items-stretch gap-2 lg:flex-row lg:items-center"
        >
          {AWS_COPY.nodes.map((node) => (
            <div key={node.id} className="contents">
              <div className="rounded-md border-[1.5px] border-blush bg-ivory p-3 lg:w-[126px] lg:shrink-0">
                <div className="type-ui-label text-brown">{node.title}</div>
                <div className="type-caption mt-0.5 leading-[1.3] text-ink-3">{node.sub}</div>
              </div>
              <ConnectorLine />
            </div>
          ))}

          {/* Larger Step Functions workflow node with 5 replay stages */}
          <div className="min-w-0 flex-1 rounded-md border-[1.5px] border-blush bg-blush-mat p-3.5">
            <div className="type-ui-label text-maroon">Step Functions</div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {AWS_COPY.workflowStages.map((stage, idx) => {
                const filled = idx < activeStages;
                return (
                  <div
                    key={stage}
                    style={
                      filled
                        ? { backgroundColor: 'var(--maroon)', borderColor: 'var(--maroon)', color: 'var(--white)' }
                        : undefined
                    }
                    className={`rounded-xs border px-2.5 py-1.5 text-center text-[13px] font-semibold whitespace-nowrap ${
                      filled
                        ? 'border-maroon bg-maroon text-white'
                        : 'border-blush bg-ivory text-brown'
                    }`}
                  >
                    {stage}
                  </div>
                );
              })}
            </div>
          </div>

          <ConnectorLine />

          <div className="rounded-md border-[1.5px] border-blush bg-ivory p-3 lg:w-[116px] lg:shrink-0">
            <div className="type-ui-label text-brown">{AWS_COPY.dynamoNode.title}</div>
            <div className="type-caption mt-0.5 leading-[1.3] text-ink-3">{AWS_COPY.dynamoNode.sub}</div>
          </div>
        </div>
      </div>
    </HomeSection>
  );
}
