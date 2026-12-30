# LEVELUP 3D model asset

Copy the optimized Blender export into this folder with the exact name:

`LEVELUP_SIMPLE_FINAL_WEB.glb`

The loader in `../hero-3d.js` expects this relative URL:
`assets/models/LEVELUP_SIMPLE_FINAL_WEB.glb`

The model is Draco-compressed and includes a single 10-second animation clip.
Keep the model in this path so Flask's existing static-file route can serve it.
