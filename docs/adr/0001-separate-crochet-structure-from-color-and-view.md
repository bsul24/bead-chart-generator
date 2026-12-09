# Separate crochet structure from bead color and editor view

For native authoring, preserve crochet structure independently of bead color assignments. An Unassigned Bead Position can be painted, a Skipped Stitch is locked, and repainting an Indicator Bead leaves the decrease intact. A Seam Offset changes the editor view while preserving the Pattern and its Stringing Order.

The production import workflow classifies Indicator Bead Groups by letter and count for chart labeling. That rule is useful for rendering imported instructions. Using it to recover native geometry would make structural facts change when Karli repaints a bead. Likewise, deriving stringing order from the current editor view would let a seam adjustment change the instructions she gives a customer.

This decision sets the required behavior of a native Pattern. ADR 0003 records how a saved Pattern preserves that structure. Generalized placement rules remain open. [Saved Pattern geometry](0003-preserve-explicit-native-pattern-geometry.md) · [Discovery evidence](../native-authoring-discovery.md)
