# Anableps

*keep your eyes peeled*

A sequential lens-design app that runs in the browser. It works on iPad, desktop and phone, and opens offline once added to the home screen.

- Real ray tracing: spherical, conic, even-asphere, diffractive (Binary 2) and ideal (paraxial) lens surfaces, mirrors
- Afocal image space for telescopes, beam expanders and collimators (angles in µrad, MTF in cycles/mrad, vergence in diopters)
- Analyses: lens layout, spot, ray fan, OPD, FFT MTF, field curvature, distortion, lateral color, Seidel
- Materials: Schott glasses, Ge / Si / ZnSe / ZnS, CaF2, BaF2, sapphire, MgF2, fused silica, nd/vd model glass, custom Sellmeier
- Multi-configuration (zoom); damped least-squares optimization with a merit function editor (Zemax-style operands) and a global search
- Zemax .zmx import / export

Named after *Anableps*, the four-eyed fish, whose split pupils and egg-shaped lenses see above and below the water at the same time.

Designs are stored only in the browser of the device in use; this repository holds no design data.

Files: `engine.js` (optics engine), `app.js` (interface), `samples.js` (sample designs), `sw.js` (offline cache).
