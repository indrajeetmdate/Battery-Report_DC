import React from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { ProcessedData } from '../types';
import { COLORS } from '../constants';

interface DashboardProps {
  data: ProcessedData;
  hideLoopSummary?: boolean;
}

interface ChartCardProps {
  title: string;
  id: string;
  children?: React.ReactNode;
}

const ChartCard = ({ title, id, children }: ChartCardProps) => (
  // Reduced height from 350px to 280px to create a wider aspect ratio that fits the single-page PDF better
  <div className="bg-white p-4 rounded-3xl border-2 border-gray-200 shadow-[4px_4px_0_0_#1A1C19] flex flex-col h-[280px]" id={id}>
    <h3 className="text-sm font-bold text-[#41463F] mb-2 uppercase tracking-wider border-b border-gray-100 pb-2">
      {title}
    </h3>
    <div className="flex-1 w-full h-full">
      {children}
    </div>
  </div>
);

export const Dashboard: React.FC<DashboardProps> = ({ data, hideLoopSummary = false }) => {
  const downsampledData = data.timeSeries.filter((_, i) => i % Math.max(1, Math.floor(data.timeSeries.length / 500)) === 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ChartCard title="Capacity (Ah) vs Duration" id="chart-capacity">
          <ResponsiveContainer width="100%" height="100%" minHeight={200}>
            <LineChart data={downsampledData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
              <XAxis dataKey="duration" hide />
              <YAxis domain={['auto', 'auto']} fontSize={10} tickLine={false} axisLine={false} />
              <Tooltip 
                contentStyle={{ border: 'none', borderRadius: '8px', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
              />
              <Legend verticalAlign="top" height={24} iconSize={10} wrapperStyle={{ fontSize: '12px' }}/>
              <Line 
                type="monotone" 
                dataKey="capacity" 
                name="Capacity"
                stroke={COLORS.primary} 
                strokeWidth={2} 
                dot={false} 
                activeDot={{ r: 4 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Voltage (V) vs Duration" id="chart-voltage">
          <ResponsiveContainer width="100%" height="100%" minHeight={200}>
            <LineChart data={downsampledData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
              <XAxis dataKey="duration" hide />
              <YAxis domain={['auto', 'auto']} fontSize={10} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={{ border: 'none', borderRadius: '8px', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}/>
              <Legend verticalAlign="top" height={24} iconSize={10} wrapperStyle={{ fontSize: '12px' }}/>
              <Line 
                type="monotone" 
                dataKey="voltage" 
                name="Voltage"
                stroke={COLORS.primary} 
                strokeWidth={2} 
                dot={false} 
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Current (A) vs Duration" id="chart-current">
          <ResponsiveContainer width="100%" height="100%" minHeight={200}>
            <LineChart data={downsampledData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
              <XAxis dataKey="duration" hide />
              <YAxis domain={['auto', 'auto']} fontSize={10} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={{ border: 'none', borderRadius: '8px', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}/>
              <Legend verticalAlign="top" height={24} iconSize={10} wrapperStyle={{ fontSize: '12px' }}/>
              <Line 
                type="monotone" 
                dataKey="current" 
                name="Current"
                stroke={COLORS.accent} 
                strokeWidth={2} 
                dot={false} 
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Temperature (°C) vs Duration" id="chart-temperature">
          <ResponsiveContainer width="100%" height="100%" minHeight={200}>
            <LineChart data={downsampledData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
              <XAxis dataKey="duration" hide />
              <YAxis domain={['auto', 'auto']} fontSize={10} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={{ border: 'none', borderRadius: '8px', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}/>
              <Legend verticalAlign="top" height={24} iconSize={10} wrapperStyle={{ fontSize: '12px' }}/>
              <Line 
                type="monotone" 
                dataKey="temperature" 
                name="Temperature"
                stroke="#d64933" 
                strokeWidth={2} 
                dot={false} 
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {!hideLoopSummary && (
      <div className="mt-8 mb-4">
        <div className="bg-white p-8 rounded-3xl border-2 border-gray-200 shadow-[8px_8px_0_0_#1A1C19]">
            <h3 className="text-xl font-bold text-[#1A1C19] mb-4 uppercase tracking-tighter">Loop Summary</h3>
            <div className="overflow-x-auto">
                <table className="min-w-full text-sm text-left">
                    <thead className="bg-[#B4D192] text-[#41463F]">
                        <tr>
                            <th className="px-4 py-2">Metric</th>
                            <th className="px-4 py-2">Value</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {data.loopSummary.map((item, idx) => (
                            <tr key={idx} className="hover:bg-gray-50">
                                <td className="px-4 py-2 font-medium">{item.metric}</td>
                                <td className="px-4 py-2">{item.value}</td>
                            </tr>
                        ))}
                        {data.loopSummary.length === 0 && (
                            <tr><td colSpan={2} className="px-4 py-2 text-center text-gray-500">No summary data found</td></tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
      </div>
      )}

      {data.traceability?.found && (data.traceability.bms.length > 0 || data.traceability.cells.length > 0) && (
        <div className="mt-8 space-y-6">
          {/* BMS Used Section */}
          {data.traceability.bms.length > 0 && (
            <div className="bg-white p-8 rounded-3xl border-2 border-gray-200 shadow-[8px_8px_0_0_#1A1C19]">
              <h3 className="text-xl font-bold text-[#1A1C19] mb-4 uppercase tracking-tighter">
                BMS Used in Battery Pack
              </h3>
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm text-left">
                  <thead className="bg-[#B4D192] text-[#41463F]">
                    <tr>
                      <th className="px-4 py-2">BMS Model / Name</th>
                      <th className="px-4 py-2">Make / Brand</th>
                      <th className="px-4 py-2">BMS Serial / Unit ID</th>
                      <th className="px-4 py-2">Batch Invoice</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {data.traceability.bms.map((bms, idx) => (
                      <tr key={idx} className="hover:bg-gray-50">
                        <td className="px-4 py-2 font-bold text-[#1A1C19]">{bms.name}</td>
                        <td className="px-4 py-2">{bms.makeModel || '—'}</td>
                        <td className="px-4 py-2 font-mono text-xs">
                          {bms.serials.length > 0
                            ? bms.serials.join(', ')
                            : (bms.rawTokens && bms.rawTokens.length > 0 ? bms.rawTokens.join(', ') : 'Assigned')}
                        </td>
                        <td className="px-4 py-2 font-mono text-xs">{bms.invoiceNumber || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Individual Cell Test Data Section */}
          {data.traceability.cells.length > 0 && (
            <div className="bg-white p-8 rounded-3xl border-2 border-gray-200 shadow-[8px_8px_0_0_#1A1C19]">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
                <div>
                  <h3 className="text-xl font-bold text-[#1A1C19] uppercase tracking-tighter">
                    Individual Cell Test Data ({data.traceability.cells.length} Cells)
                  </h3>
                  {data.traceability.recipeName && (
                    <p className="text-xs text-gray-500 font-medium mt-0.5">
                      SKU: {data.traceability.recipeName} • Unit ID: {data.traceability.unitId}
                    </p>
                  )}
                </div>
                {data.traceability.summary && (
                  <div className="flex flex-wrap gap-2 text-xs font-bold">
                    {data.traceability.summary.avgCapacityAh !== null && (
                      <span className="px-3 py-1 rounded-full bg-green-50 text-[#41463F] border border-[#B4D192]">
                        Avg Cap: {data.traceability.summary.avgCapacityAh} Ah
                      </span>
                    )}
                    {data.traceability.summary.avgResistance !== null && (
                      <span className="px-3 py-1 rounded-full bg-gray-100 text-[#41463F] border border-gray-200">
                        Avg IR: {data.traceability.summary.avgResistance} mΩ
                      </span>
                    )}
                    {data.traceability.summary.avgVoltage !== null && (
                      <span className="px-3 py-1 rounded-full bg-gray-100 text-[#41463F] border border-gray-200">
                        Avg V: {data.traceability.summary.avgVoltage} V
                      </span>
                    )}
                  </div>
                )}
              </div>
              <div className="overflow-x-auto max-h-[420px] overflow-y-auto border border-gray-100 rounded-xl">
                <table className="min-w-full text-sm text-left">
                  <thead className="bg-[#B4D192] text-[#41463F] sticky top-0">
                    <tr>
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">Cell Serial Number</th>
                      <th className="px-3 py-2">Batch / Make</th>
                      <th className="px-3 py-2">Capacity</th>
                      <th className="px-3 py-2">IR (mΩ)</th>
                      <th className="px-3 py-2">Voltage (V)</th>
                      <th className="px-3 py-2">Grade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {data.traceability.cells.map((cell, idx) => (
                      <tr key={`${cell.batchId}-${cell.serialNumber}-${idx}`} className="hover:bg-gray-50">
                        <td className="px-3 py-2 font-mono text-xs text-gray-500">{idx + 1}</td>
                        <td className="px-3 py-2 font-mono font-bold text-[#1A1C19]">{cell.serialNumber}</td>
                        <td className="px-3 py-2 text-xs">
                          {cell.batchName}{cell.makeModel ? ` (${cell.makeModel.trim()})` : ''}
                        </td>
                        <td className="px-3 py-2 font-mono text-xs font-semibold">{cell.capacityFormatted || '—'}</td>
                        <td className="px-3 py-2 font-mono text-xs">
                          {cell.resistance !== null && cell.resistance !== undefined ? `${cell.resistance} mΩ` : '—'}
                        </td>
                        <td className="px-3 py-2 font-mono text-xs">
                          {cell.voltage !== null && cell.voltage !== undefined ? `${cell.voltage} V` : '—'}
                        </td>
                        <td className="px-3 py-2 text-xs font-bold">{cell.grade ? `Grade ${cell.grade}` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};