// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { usePdfStore } from "../../store/usePdfStore";
import { TourOverlay } from "./TourOverlay";

beforeEach(() => {
  usePdfStore.getState().reset();
});

afterEach(() => {
  cleanup();
});

describe("TourOverlay focus accessibility", () => {
  it("moves focus to the card, preserves typing focus when the step changes, and restores focus on close", async () => {
    const outside = document.createElement("button");
    outside.textContent = "outside";
    document.body.appendChild(outside);
    outside.focus();

    render(<TourOverlay />);
    act(() =>
      usePdfStore.setState({
        tourActive: true,
        tourStepIndex: 0,
        phase: "drop",
      }),
    );

    const firstDialog = await screen.findByRole("dialog", {
      name: "Load a PDF",
    });
    expect(document.activeElement).toBe(firstDialog);

    const input = document.createElement("input");
    document.body.appendChild(input);
    input.focus();
    act(() => usePdfStore.setState({ tourStepIndex: 1 }));

    await screen.findByRole("dialog", { name: "Select pages" });
    expect(document.activeElement).toBe(input);

    fireEvent.click(screen.getByRole("button", { name: "Close tour" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(outside);

    outside.remove();
    input.remove();
  });
});
