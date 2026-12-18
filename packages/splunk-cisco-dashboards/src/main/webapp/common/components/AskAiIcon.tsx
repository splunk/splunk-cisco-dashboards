import React, { useId } from 'react';
import styled from 'styled-components';
import { Sparkles } from '@/common/icons/SuiIcon';

const AskAiSparkles = styled(Sparkles)<{ $gradientId: string }>`
    path, use {
        fill: ${({ $gradientId }) => `url("#${$gradientId}")`};
    }

    @media (forced-colors: active), (prefers-contrast: more) {
        path, use { fill: currentColor; }
    }
`;

export default function AskAiIcon({ size = 24 }: { size?: number }) {
    const iconGradientId = useId();
    return (
        <AskAiSparkles aria-hidden="true" variant="filled" size={size} $gradientId={iconGradientId}>
            <defs>
                {/* Match the gradient in Splunk Search's AI Assistant launcher. */}
                <linearGradient id={iconGradientId} x1="0" y1="0" x2="27.7119" y2="5.58624" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#FFAB0F" />
                    <stop offset="0.993998" stopColor="#FF0F7B" />
                </linearGradient>
            </defs>
        </AskAiSparkles>
    );
}
