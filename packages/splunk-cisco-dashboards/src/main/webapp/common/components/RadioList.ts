import RadioList from '@splunk/react-ui/RadioList';
import styled, { css } from 'styled-components';

// Splunk Web can shrink the min-content track to the inner dot's width.
// Reserve the full SUI ring and let long labels wrap in the second track.
export const radioSizing = css`
    && input[type='radio'] {
        box-sizing: border-box;
        inline-size: 20px;
        min-inline-size: 20px;
        block-size: 20px;
        min-block-size: 20px;
        flex-shrink: 0;
    }
`;

const AppRadioList = styled(RadioList)`${radioSizing}`;
export default Object.assign(AppRadioList, { Option: RadioList.Option });
