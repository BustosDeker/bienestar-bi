import { BarChart, HeatmapChart, LineChart, RadarChart } from 'echarts/charts';
import { AriaComponent, GridComponent, LegendComponent, LegendScrollComponent, RadarComponent, TooltipComponent, VisualMapComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([BarChart, HeatmapChart, LineChart, RadarChart, AriaComponent, GridComponent, LegendComponent, LegendScrollComponent, RadarComponent, TooltipComponent, VisualMapComponent, CanvasRenderer]);
export { echarts };
