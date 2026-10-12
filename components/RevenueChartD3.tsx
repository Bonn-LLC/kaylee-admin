"use client";

import React, { useId, useMemo, useRef, useState, useEffect } from "react";
import * as d3 from "d3";

export interface DayRevenue {
  date: string;
  revenue: number;
  count: number;
}

interface RevenueChartD3Props {
  data: DayRevenue[];
  today: string;
  formatMoney: (val: number) => string;
  formatCompactMoney: (val: number) => string;
  formatDate: (val: string) => string;
}

export function RevenueChartD3({
  data,
  today,
  formatMoney,
  formatCompactMoney,
  formatDate,
}: RevenueChartD3Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(600);
  const [hoveredDay, setHoveredDay] = useState<{
    item: DayRevenue;
    x: number;
    y: number;
  } | null>(null);

  const gradientId = useId();
  const height = 210;
  const margin = { top: 16, right: 54, bottom: 28, left: 10 };

  // Đo chiều rộng container để responsive tự động
  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      if (entries[0]?.contentRect.width) {
        setContainerWidth(entries[0].contentRect.width);
      }
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  const innerWidth = Math.max(10, containerWidth - margin.left - margin.right);
  const innerHeight = Math.max(10, height - margin.top - margin.bottom);

  // Tính toán scales bằng D3
  const { xScale, yScale, yTicks, tickStep } = useMemo(() => {
    const maxVal = Math.max(1, ...data.map((d) => d.revenue));

    const x = d3
      .scaleBand<string>()
      .domain(data.map((d) => d.date))
      .range([0, innerWidth])
      .paddingInner(0.22)
      .paddingOuter(0.08);

    const y = d3
      .scaleLinear()
      .domain([0, maxVal])
      .nice(4)
      .range([innerHeight, 0]);

    const ticks = y.ticks(4);

    // Tính bước nhảy hiển thị nhãn trục X dựa trên độ rộng thực tế
    // Khi màn hình nhỏ (mobile), chỉ hiển thị các mốc (VD: mùng 1, 5, 10, 15, 20, 25, 30 hoặc cách 2 ngày)
    let step = 1;
    if (innerWidth < 360) {
      step = 5; // Màn hình rất nhỏ: hiện ngày 1, 5, 10, 15, 20, 25, 30...
    } else if (innerWidth < 520) {
      step = 3; // Màn hình mobile vừa: hiện ngày 1, 4, 7, 10, 13...
    } else if (innerWidth < 680) {
      step = 2; // Màn hình tablet nhỏ: hiện ngày lẻ
    }

    return { xScale: x, yScale: y, yTicks: ticks, tickStep: step };
  }, [data, innerWidth, innerHeight]);

  return (
    <div
      ref={containerRef}
      className="relative w-full select-none"
      onMouseLeave={() => setHoveredDay(null)}
    >
      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${containerWidth} ${height}`}
        className="overflow-visible"
      >
        <defs>
          {/* Gradient cho cột doanh thu ngày thường */}
          <linearGradient
            id={`${gradientId}-normal`}
            x1="0"
            y1="0"
            x2="0"
            y2="1"
          >
            <stop offset="0%" stopColor="#78350f" />
            <stop offset="100%" stopColor="#92400e" />
          </linearGradient>

          {/* Gradient cho cột ngày hôm nay */}
          <linearGradient
            id={`${gradientId}-today`}
            x1="0"
            y1="0"
            x2="0"
            y2="1"
          >
            <stop offset="0%" stopColor="#d97706" />
            <stop offset="100%" stopColor="#b45309" />
          </linearGradient>
        </defs>

        <g transform={`translate(${margin.left}, ${margin.top})`}>
          {/* Đường kẻ ngang Gridlines */}
          {yTicks.map((tickVal) => {
            const yPos = yScale(tickVal);
            return (
              <g key={`grid-${tickVal}`} transform={`translate(0, ${yPos})`}>
                <line
                  x1={0}
                  x2={innerWidth}
                  stroke="#e6d5bc"
                  strokeDasharray={tickVal === 0 ? "none" : "3 3"}
                  strokeWidth={1}
                />
                {/* Nhãn trục Y bên phải */}
                <text
                  x={innerWidth + 8}
                  y={3}
                  textAnchor="start"
                  className="fill-camel-600 font-mono text-[10px]"
                >
                  {formatCompactMoney(tickVal)}
                </text>
              </g>
            );
          })}

          {/* Render các cột Bar Chart */}
          {data.map((d, index) => {
            const x = xScale(d.date) ?? 0;
            const barW = Math.max(2, xScale.bandwidth());
            const hasRevenue = d.revenue > 0;
            const isToday = d.date === today;
            const dayNum = Number(d.date.slice(-2));

            // Quyết định có hiển thị nhãn số ngày bên dưới hay không:
            // Luôn ưu tiên hiển thị ngày hôm nay, hoặc ngày đầu tháng, hoặc các mốc chia theo tickStep
            const shouldShowLabel =
              tickStep === 1 ||
              isToday ||
              dayNum === 1 ||
              (tickStep === 5 && dayNum % 5 === 0) ||
              (tickStep === 3 && (dayNum - 1) % 3 === 0) ||
              (tickStep === 2 && dayNum % 2 === 1);

            // Chiều cao cột: nếu bằng 0 thì vẫn giữ min 3px mờ mờ
            const barHeight = hasRevenue
              ? Math.max(4, innerHeight - yScale(d.revenue))
              : 3;
            const y = innerHeight - barHeight;

            const isHovered = hoveredDay?.item.date === d.date;

            return (
              <g
                key={d.date}
                className="cursor-pointer"
                onMouseEnter={() => {
                  setHoveredDay({
                    item: d,
                    x: margin.left + x + barW / 2,
                    y: margin.top + y,
                  });
                }}
              >
                {/* Vùng cảm ứng chuột mở rộng để dễ hover */}
                <rect
                  x={x}
                  y={0}
                  width={barW}
                  height={innerHeight}
                  fill="transparent"
                />

                {/* Cột chính */}
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={barHeight}
                  rx={Math.min(2, barW / 2)}
                  fill={
                    isToday
                      ? `url(#${gradientId}-today)`
                      : hasRevenue
                        ? `url(#${gradientId}-normal)`
                        : "#e2ceba"
                  }
                  className="transition-all duration-150"
                  opacity={isHovered ? 1 : 0.9}
                  filter={isHovered ? "brightness(1.15)" : undefined}
                />

                {/* Nhãn trục X (số ngày) */}
                {shouldShowLabel && (
                  <text
                    x={x + barW / 2}
                    y={innerHeight + 16}
                    textAnchor="middle"
                    className={`text-[9px] sm:text-[10px] transition-colors ${
                      isToday
                        ? "fill-amber-700 font-bold"
                        : "fill-camel-600 font-medium"
                    }`}
                  >
                    {dayNum}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      </svg>

      {/* Floating Tooltip HTML neo theo toạ độ cột */}
      {hoveredDay && (
        <div
          className="pointer-events-none absolute z-50 -translate-x-1/2 -translate-y-[calc(100%+10px)] rounded-lg bg-camel-950 px-2.5 py-1.5 text-center text-xs text-camel-50 shadow-2xl transition-all duration-75 ease-out"
          style={{
            left: `${hoveredDay.x}px`,
            top: `${hoveredDay.y}px`,
          }}
        >
          <div className="whitespace-nowrap font-semibold text-amber-300">
            {formatMoney(hoveredDay.item.revenue)}
          </div>
          <div className="whitespace-nowrap text-[10px] text-camel-300">
            {formatDate(hoveredDay.item.date)} · {hoveredDay.item.count} lịch
          </div>
          <div className="absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 bg-camel-950" />
        </div>
      )}
    </div>
  );
}
