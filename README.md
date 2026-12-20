# Anableps

*keep your eyes peeled*

A sequential lens-design app that runs in the browser. It works on iPad, desktop and phone, and opens offline once added to the home screen.

- Real ray tracing: spherical, conic, even-asphere and diffractive (Binary 2) surfaces, mirrors
- Analyses: lens layout, spot, ray fan, OPD, FFT MTF, field curvature, distortion, lateral color, Seidel
- Materials: Schott glasses, Ge / Si / ZnSe / ZnS, CaF2, BaF2, sapphire, MgF2, fused silica, nd/vd model glass, custom Sellmeier
- Multi-configuration (zoom), damped least-squares optimization
- Zemax .zmx import / export

Named after *Anableps*, the four-eyed fish, whose split pupils and egg-shaped lenses see above and below the water at the same time.

Designs are stored only in the browser of the device in use; this repository holds no design data.

Files: `engine.js` (optics engine), `app.js` (interface), `samples.js` (sample designs), `sw.js` (offline cache).
