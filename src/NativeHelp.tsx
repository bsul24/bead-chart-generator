import { useRef, type MouseEvent } from "react";

function onBackdrop(event: MouseEvent<HTMLDialogElement>) {
  // The browser targets the dialog itself for both backdrop and border clicks.
  if (event.target !== event.currentTarget) return false;
  const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
  return event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom;
}

export default function NativeHelp() {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const startedOutside = useRef(false);

  return (
    <>
      <button type="button" className="secondary-button" aria-haspopup="dialog" onClick={event => {
        event.currentTarget.focus();
        dialog.current?.showModal();
        content.current?.scrollTo(0, 0);
      }}>Help</button>
      <dialog ref={dialog} className="native-help" aria-labelledby="native-help-title"
        onPointerDown={event => { startedOutside.current = onBackdrop(event); }}
        onClick={event => {
          if (startedOutside.current && onBackdrop(event)) event.currentTarget.close();
        }}
        onKeyDown={event => {
          // Keep both Tab directions cycling between Close and the scrollable guide.
          if (event.key !== "Tab") return;
          event.preventDefault();
          (event.target === close.current ? content : close).current?.focus();
        }}>
        <header>
          <strong id="native-help-title">Help</strong>
          <button ref={close} type="button" onClick={() => dialog.current?.close()}>Close</button>
        </header>
        <div ref={content} tabIndex={0} role="region" aria-label="Help topics">
          <h3>Designer</h3>
          <ul>
            <li>Enter a hex color (like #336699) and choose <b>Add Swatch</b>. Choose a letter under
              {" "}<b>Paint Swatch</b>. To recolor that letter everywhere, enter a new color and choose <b>Update Swatch</b>.</li>
            <li><b>Paint bead</b> by clicking or dragging. <b>Fill connected area</b> colors adjoining beads with
              the same letter or adjoining unassigned positions. <b>Fill all</b> recolors every bead. Skipped Stitches stay locked.</li>
            <li>Use <b>Paint Row</b> or <b>Paint Column</b> to preview and paint a line at the current Seam Offset.
              Both tools pass over Skipped Stitches and the Linked Color Group.</li>
            <li>Choose an <b>Indicator Bead Swatch</b> or paint a linked bead to recolor all Indicator Beads
              and every bead in the final Design Row together.</li>
            <li>Choose <b>Select motif</b>, then click a motif. Shift-click to add or remove one.
              Background Bead Letters, unassigned positions and linked beads are excluded.</li>
            <li>Choose <b>Restore with</b> for the spaces left behind. Drag to move, or choose <b>Duplicate</b> then
              drag to copy. Use the <b>Undo</b> and <b>Redo</b> buttons to revisit edits.</li>
            <li>Seam Offset, Center guide and Cell size only change your view. <b>Show First-Row Marker</b> saves with the Pattern.</li>
          </ul>
          <h3>Keyboard</h3>
          <ul>
            <li>On the canvas, use the arrow keys to move focus. Press <b>Enter</b> or <b>Space</b> to use
              the current tool on that bead. <b>Escape</b> cancels a paint stroke or motif drag.</li>
            <li>On Artwork tabs, use <b>Left</b> or <b>Right</b> to switch tabs, <b>Home</b> for the first and <b>End</b> for the last.</li>
          </ul>
          <h3>Artwork</h3>
          <ol>
            <li>Use <b>Save Pattern</b> once to keep even unfinished work in this browser.
              After that, changes save automatically after about 30 seconds, including while you work in Import.
              Check Stringing Quantities and use <b>Locate in designer</b> to fill missing colors.</li>
            <li>Review the <b>Visual Preview</b> and check <b>Stringing Charts</b> one section at a time or all together.</li>
            <li>Valid bead size and chart layout edits normally update live. For pending changes like section grouping,
              choose <b>Apply settings</b> or <b>Discard input</b>. Use <b>Save Pattern</b> to save immediately.</li>
            <li>Both downloads require a complete, current saved revision. Follow the status until it says <b>Ready to export</b>.
              {" "}<b>Download SVG</b> saves the Visual Preview or one Stringing Section.
              {" "}<b>Download All SVGs</b> gives you a ZIP of charts only.</li>
          </ol>
        </div>
      </dialog>
    </>
  );
}
