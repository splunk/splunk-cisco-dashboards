import React, { useState, useEffect } from 'react';
import SplunkVisualization from '@splunk/visualizations/common/SplunkVisualization';


import Modal from '@splunk/react-ui/Modal';
import Button from '@splunk/react-ui/Button';


import Text from '@splunk/react-ui/Text';





import Tooltip from '@splunk/react-ui/Tooltip';

import ControlGroup from '@splunk/react-ui/ControlGroup';
import CardLayout from '@splunk/react-ui/CardLayout';
import ChartSingleValue from '@splunk/react-icons/ChartSingleValue';
import ChartPie from '@splunk/react-icons/ChartPie';
import ChartLine from '@splunk/react-icons/ChartLine';
import ChartArea from '@splunk/react-icons/ChartArea';
import ChartBar from '@splunk/react-icons/ChartBar';
import TableList from '@splunk/react-icons/TableList';
import ChartSingleValueRadial from '@splunk/react-icons/ChartSingleValueRadial';
import ChartColumn from '@splunk/react-icons/ChartColumn';
import Card from '@splunk/react-ui/Card';
import CheckRadio from '@splunk/react-icons/CheckRadio';
import ColumnLayout from '@splunk/react-ui/ColumnLayout';
import Heading from '@splunk/react-ui/Heading';

import DOMPurify from 'dompurify';
import InformationCircle from '@splunk/react-icons/InformationCircle';
import { cloneDeep } from 'lodash-es';
import useDashboardStore from '../../../state/dashboardStore';
import CustomTooltip from '../../CustomTooltip/CustomTooltip';
import { getSearches } from '../../../lib/searchbase';

const chartIcons = [
    ['table', TableList], ['bar', ChartBar], ['line', ChartLine], ['area', ChartArea],
    ['column', ChartColumn], ['pie', ChartPie], ['singlevalueradial', ChartSingleValueRadial],
];

function chartIcon(visualization) {
    if (!visualization) {
        return <TableList width={40} height={40} />;
    }
    const Icon = chartIcons.find(([name]) => visualization.includes(name))?.[1] ?? ChartSingleValue;
    return <Icon width={40} height={40} />;
}

const findKeyForDsName = (data, name) =>
    Object.keys(data).find((key) => data[key].name === name);

const generateRandomString = (length = 10) => {
    const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < length; i += 1) {
        result += characters.charAt(Math.floor(Math.random() * characters.length));
    }
    return result;
};

const newInsightKpiVizConfig = (search, searchKey) => {
    let vizOptions = {};
    try {
        vizOptions = search.content.viz_options ? JSON.parse(search.content.viz_options) : {};
    } catch (error) {
        vizOptions = {};
        console.error(error);
    }
    return {
        visualizationId: `viz_insightKpi_${generateRandomString()}`,
        visualizationDefinition: {
            type: search.content.default_viz ? search.content.default_viz : 'splunk.table',
            title: search.content.search_name,
            description: search.content.description.replace(/(<([^>]+)>)/gi, ''),
            dataSources: {
                primary: searchKey,
            },
            options: vizOptions,
        },
    };
};

const VizKpi = (props) => {
    const { width, height, options, id } = props;
    // const backgroundColor = options?.backgroundColor || 'transparent';

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [searches, setSearches] = useState([]);
    const [selectedKpi, setSelectedKpi] = useState();
    const [searchText, setSearchText] = useState('');
    const { dashboardCoreApi } = useDashboardStore();

    useEffect(() => {
        const getSearchesList = async () => {
            const data = await getSearches();
            if (data.entry)
                {setSearches(data.entry.filter((s) => String(s.content.search_hidden) === '0'));}
            else {setSearches([]);}
        };
        getSearchesList();
    }, []);



    const handleAddKPI = () => {
        if (dashboardCoreApi) {
            // create the new search in datasource
            const searchName = `ds_${selectedKpi.name.replaceAll('#', '').replace(' ', '_')}`;
            let searchKey = findKeyForDsName(
                dashboardCoreApi.coreApi.getDefinition().dataSources,
                searchName,
            );
            if (!searchKey) {
                dashboardCoreApi.createDataSource({
                    type: 'ds.searchbase',
                    options: {
                        ref: selectedKpi.name,
                        /* queryParameters: {
                            earliest: selectedKpi.content.dispatch_earliest_time,
                            latest: selectedKpi.content.dispatch_latest_time,
                        }, */
                    },
                    name: searchName,
                });

                searchKey = findKeyForDsName(
                    dashboardCoreApi.coreApi.getDefinition().dataSources,
                    searchName,
                );
            }

            if (searchKey) {
                const def = cloneDeep(dashboardCoreApi.coreApi.getDefinition());
                def.visualizations[id] = {
                    ...newInsightKpiVizConfig(selectedKpi, searchKey).visualizationDefinition,
                };
                dashboardCoreApi.coreApi.updateDefinition(def);
            }
            setIsModalOpen(false);
        }
    };

    return (
        <>
            <Tooltip content="Choose a KPI search">
                <button
                    type="button"
                    aria-label="Choose a KPI search"
                    disabled={options.readonly}
                    style={{
                        width,
                        height,
                        border: 0,
                        padding: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        boxSizing: 'border-box',
                        cursor: options.readonly ? 'auto' : 'pointer',
                        backgroundImage: "url('/static/app/splunk-cisco-dashboards/placeholder.svg')",
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                    }}
                    onClick={() => {
                        if (options.readonly) {
                            return;
                        }
                        setIsModalOpen(true);
                        setSelectedKpi(undefined);
                        setSearchText('');
                    }}
                >
                    <span
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: '100%',
                            height: '50%',
                        }}
                    >
                        <img
                            alt=""
                            src="/static/app/splunk-cisco-dashboards/icn_view.svg"
                            style={{ height: '100%', width: '100%' }}
                         />
                    </span>
                </button>
            </Tooltip>

            {/* Modal */}

            <Modal
                open={isModalOpen}
                onRequestClose={() => setIsModalOpen(false)}
                style={{ width: '700px', maxWidth: '90vw' }}
            >
                <Modal.Header title="KPI Selector" />
                <Modal.Body>
                    <ControlGroup label="Filter">
                        <Text
                            value={searchText}
                            onChange={(e, { value }) => {
                                setSearchText(value);
                            }}
                         />
                    </ControlGroup>
                    <ControlGroup label="Searches">
                        <CardLayout
                            cardMaxWidth="100%"
                            cardMinWidth="100%"
                            cardWidth="100%"
                            wrapCards
                            gutterSize={10}
                        >
                            {searches
                                .filter(
                                    (s) =>
                                        (s.content.search_name !== undefined && s.content.search_name !== null) &&
                                        (s.content.search_name !== undefined && s.content.search_name !== null) &&
                                        String(s.content.search_hidden) !== '1',
                                )
                                .filter((s) =>
                                    s.content.search_name.toLowerCase().includes(searchText.toLowerCase()) ||
                                    s.name.toLowerCase().includes(searchText.toLowerCase())
                                )
                                .map((search) => (
                                    <Card
                                        onClick={() => {
                                            setSelectedKpi(search);
                                        }}
                                    >
                                        <Card.Body>
                                            <ColumnLayout style={{ width: '100%' }}>
                                                <ColumnLayout.Row>
                                                    <ColumnLayout.Column span={2}>
                                                        {chartIcon(search.content.default_viz)}
                                                    </ColumnLayout.Column>
                                                    <ColumnLayout.Column span={9}>
                                                        <div style={{ display: 'flex' }}>
                                                            <div>
                                                                <Heading level={4}>
                                                                    {search.content.search_name}
                                                                </Heading>
                                                                <Heading
                                                                    level={6}
                                                                    style={{
                                                                        color: '#8a8a8a',
                                                                        fontWeight: 'normal',
                                                                    }}
                                                                >
                                                                    {search.name}
                                                                </Heading>
                                                            </div>
                                                            <CustomTooltip
                                                                width={500}
                                                                height={300}
                                                                delay="300"
                                                                placement="right"
                                                                type="card"
                                                                title={search.content.search_name}
                                                                description={
                                                                    <div
                                                                        // eslint-disable-next-line react/no-danger -- Only DOMPurify-sanitized description markup is rendered.
                                                                        dangerouslySetInnerHTML={{
                                                                            __html: DOMPurify.sanitize(
                                                                                search.content
                                                                                    .description,
                                                                                {
                                                                                    USE_PROFILES: {
                                                                                        html: true,
                                                                                    },
                                                                                },
                                                                            ),
                                                                        }}
                                                                    />
                                                                }
                                                            >
                                                                <InformationCircle
                                                                    style={{
                                                                        width: 20,
                                                                        height: 20,
                                                                        marginLeft: 15,
                                                                    }}
                                                                 />
                                                            </CustomTooltip>
                                                        </div>
                                                    </ColumnLayout.Column>
                                                    <ColumnLayout.Column span={1}>
                                                        <CheckRadio
                                                            color="#00bcd4"
                                                            variant={
                                                                search.name === selectedKpi?.name
                                                                    ? 'filled'
                                                                    : 'default'
                                                            }
                                                            height="20px"
                                                            width="20px"
                                                        />
                                                    </ColumnLayout.Column>
                                                </ColumnLayout.Row>
                                            </ColumnLayout>
                                        </Card.Body>
                                    </Card>
                                ))}
                        </CardLayout>
                    </ControlGroup>
                </Modal.Body>
                <Modal.Footer>
                    <Button
                        appearance="default"
                        label="Cancel"
                        onClick={() => {
                            setIsModalOpen(false);
                        }}
                     />
                    <Button
                        appearance="primary"
                        label="Select"
                        onClick={() => {
                            handleAddKPI();
                        }}
                        disabled={!selectedKpi}
                     />
                </Modal.Footer>
            </Modal>
        </>
    );
};

VizKpi.propTypes = {
    ...SplunkVisualization.propTypes,
};
VizKpi.defaultProps = {
    ...SplunkVisualization.defaultProps,
};

export default VizKpi;
