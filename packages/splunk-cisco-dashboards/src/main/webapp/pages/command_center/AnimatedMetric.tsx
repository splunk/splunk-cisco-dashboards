import React, { useLayoutEffect, useRef, useState } from 'react';
import type { CenterPanel } from './catalog';
import { countUpDuration, countUpValue, formatFrame, type headline } from './presentation';

// Stay mounted through loading so each metric can resume from its last visible frame.
export default function AnimatedMetric({ panel, reading, loading }: {
    panel: CenterPanel;
    reading: ReturnType<typeof headline>;
    loading: boolean;
}) {
    const { target, label, exact } = reading;
    const previous = useRef(0);
    const [shown, setShown] = useState(0);
    useLayoutEffect(() => {
        if (loading) {return undefined;}
        if (target === null || Math.abs(target) > Number.MAX_SAFE_INTEGER) {
            previous.current = 0;
            setShown(0);
            return undefined;
        }
        const from = previous.current;
        const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
        const draw = (value: number) => {
            previous.current = value;
            setShown(value);
        };
        if (from === target || motion.matches || document.hidden) {
            draw(target);
            return undefined;
        }
        const start = performance.now();
        let frame: number;
        function stop() {
            cancelAnimationFrame(frame);
            document.removeEventListener('visibilitychange', finish);
            motion.removeEventListener('change', finish);
        }
        const finish = () => {
            stop();
            draw(target);
        };
        const tick = (now: number) => {
            const elapsed = now - start;
            if (elapsed >= countUpDuration) {finish(); return;}
            draw(countUpValue(from, target, elapsed));
            frame = requestAnimationFrame(tick);
        };
        document.addEventListener('visibilitychange', finish);
        motion.addEventListener('change', finish);
        frame = requestAnimationFrame(tick);
        return stop;
    }, [target, loading]);

    if (loading) {return null;}
    const moving = target !== null && Math.abs(target) <= Number.MAX_SAFE_INTEGER && shown !== target;
    return <strong title={exact} aria-hidden="true">{moving ? formatFrame(panel, shown, target) : label}</strong>;
}
