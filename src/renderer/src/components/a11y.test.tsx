// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ColorPicker } from "./ColorPicker";
import { GROUP_COLORS } from "../types/pdf";
import { SaveConfirmModal } from "../phases/PageSelector/SaveConfirmModal";
import { ReplaceFilesModal } from "../phases/OutputConfig/ReplaceFilesModal";
import { PageContextMenu } from "../phases/PageSelector/PageContextMenu";
import { SaveGatePopover } from "../phases/PageSelector/SaveGatePopover";

afterEach(cleanup);

describe("ColorPicker", () => {
  it("opens a labelled dialog, selects a preset, and restores focus on Escape", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ColorPicker color="#6366f1" onChange={onChange} />);

    const swatch = screen.getByRole("button", { name: "Change color" });
    expect(swatch.getAttribute("aria-expanded")).toBe("false");
    await user.click(swatch);
    expect(screen.getByRole("dialog", { name: "Choose color" })).toBeTruthy();
    expect(swatch.getAttribute("aria-expanded")).toBe("true");

    await user.click(
      screen.getByRole("button", { name: `Select color ${GROUP_COLORS[1]}` }),
    );
    expect(onChange).toHaveBeenCalledWith(GROUP_COLORS[1]);
    expect(swatch.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(swatch);

    await user.click(swatch);
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Choose color" })).toBeNull(),
    );
    expect(document.activeElement).toBe(swatch);
  });
});

describe("confirm modals", () => {
  it("labels the save confirm dialog, focuses Cancel, traps Tab, and closes on Escape", () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(
      <SaveConfirmModal
        rotatedCount={2}
        deletedCount={1}
        onCancel={onCancel}
        onConfirm={onConfirm}
      />,
    );

    const dialog = screen.getByRole("dialog", {
      name: "This will permanently overwrite the original file",
    });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    const cancel = screen.getByRole("button", { name: "Cancel" });
    const confirm = screen.getByRole("button", {
      name: "Overwrite original file",
    });
    expect(document.activeElement).toBe(cancel);

    confirm.focus();
    fireEvent.keyDown(window, { key: "Tab" });
    expect(document.activeElement).toBe(cancel);

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
    fireEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("renders the replace files dialog with its actions", () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(
      <ReplaceFilesModal
        existingPaths={["/tmp/a.pdf", "/tmp/b.pdf"]}
        onCancel={onCancel}
        onConfirm={onConfirm}
      />,
    );
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByTitle("/tmp/a.pdf")).toBeTruthy();
    expect(screen.getByTitle("/tmp/b.pdf")).toBeTruthy();
    expect(screen.getByRole("button", { name: /replace/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /cancel/i })).toBeTruthy();
  });
});

describe("SaveGatePopover", () => {
  it("exposes a labelled dialog and save action", async () => {
    const user = userEvent.setup();
    const onSaveClick = vi.fn();
    render(<SaveGatePopover onSaveClick={onSaveClick} />);
    expect(
      screen.getByRole("dialog", { name: "Save edits first" }),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Save edits to PDF" }));
    expect(onSaveClick).toHaveBeenCalledTimes(1);
  });
});

describe("PageContextMenu", () => {
  it("labels the menu, roves focus over enabled items, and restores focus on Escape", () => {
    const trigger = document.createElement("button");
    document.body.appendChild(trigger);
    trigger.focus();

    const onClose = vi.fn();
    render(
      <PageContextMenu
        x={10}
        y={20}
        canDelete={false}
        onRotate={vi.fn()}
        onDelete={vi.fn()}
        onClose={onClose}
      />,
    );

    const menu = screen.getByRole("menu", { name: "Page actions" });
    const left = screen.getByRole("menuitem", { name: /rotate left/i });
    const right = screen.getByRole("menuitem", { name: /rotate right/i });
    const del = screen.getByRole("menuitem", { name: /delete page/i });
    expect(del.hasAttribute("disabled")).toBe(true);
    expect(document.activeElement).toBe(left);

    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(document.activeElement).toBe(right);
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(document.activeElement).toBe(left);

    fireEvent.keyDown(menu, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });
});
