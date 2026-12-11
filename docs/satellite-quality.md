# Explicit satellite quality selection — 2026-09-08

The previous button displayed the current mode, so clicking “위성 고화질”
selected standard quality. In street-map mode, changing quality did not enable
satellite imagery at all. The two qualities are now separate explicit buttons.
Both switch to satellite imagery; choosing the selected quality is idempotent.
Street mode clears both pressed states. Saved preferences and data-saving defaults
are retained. The source remains Esri World Imagery, whose local image quality
and date vary; this does not manufacture newer imagery or additional source detail.

Browser verification at the same zoom-13 Incheon view: high quality requested
World_Imagery tile /14/6350/13953 at 128 CSS pixels; standard requested
/13/3175/6976 at 256 CSS pixels. Switching from street to high showed satellite
imagery, and selecting high a second time retained it. Source zoom remains capped
at 19. No paid provider or key was added.
