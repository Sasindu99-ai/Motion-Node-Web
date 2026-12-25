import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TimeSeriesChart } from "@/components/charts/time-series-chart";

describe("TimeSeriesChart", () => {
  it("renders empty state when no points are provided", () => {
    render(
      <TimeSeriesChart
        title="IMU Acceleration"
        unit="m/s²"
        ariaLabel="IMU acceleration chart"
        series={[{ name: "X", color: "#2563eb", points: [] }]}
        emptyMessage="Waiting for IMU samples..."
      />
    );

    expect(screen.getByText("Waiting for IMU samples...")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("renders SVG polylines and handles flat-line constant values safely", () => {
    const { container } = render(
      <TimeSeriesChart
        title="IMU Acceleration"
        unit="m/s²"
        ariaLabel="IMU acceleration chart"
        series={[
          {
            name: "Z",
            color: "#ea580c",
            points: [
              { x: 0, y: 9.81 },
              { x: 1, y: 9.81 },
            ],
          },
          {
            name: "X",
            color: "#2563eb",
            points: [
              { x: 0, y: 0.0 },
              { x: 1, y: 0.1 },
            ],
          },
        ]}
      />
    );

    expect(
      screen.getByRole("img", { name: "IMU acceleration chart" })
    ).toBeInTheDocument();
    expect(container.querySelectorAll("polyline")).toHaveLength(2);
    expect(screen.getByText("9.81 m/s²")).toBeInTheDocument();
  });
});
