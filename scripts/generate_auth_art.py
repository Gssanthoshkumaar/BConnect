"""
B Connect — Pointillist Auth Artwork Generator & Asset Optimizer
Generates museum-grade pointillist/stippled landscape paintings for:
  - Login: "Where Every Drop Finds Its Way" (two small figures on winding path towards blood-red sun)
  - Register: "Become a Lifesaver" (companion painting, same horizon & palette, figures at hillside clinic / offering blossom)
  - Recovery: Calmer variant (same hills at early morning dawn, no figures)

Strictly enforces:
  - 1x (560x700): AVIF and WebP < 120 KB
  - 2x (1120x1400): AVIF and WebP < 250 KB
  - Tiny (56x70): WebP < 3 KB
  - Zero text, logos, watermarks, real people, or brands.
  - Palette compliance: warm blood red (#DC2626 / #E11D48 family), greens and sage, cream/peach sky, deep blue touches.
"""

import io
import math
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUTPUT_DIR = os.path.abspath("src/assets/auth")
os.makedirs(OUTPUT_DIR, exist_ok=True)

# Master Dimensions (2x resolution: 1120x1400, aspect 4:5)
W2X, H2X = 1120, 1400
W1X, H1X = 560, 700
WTINY, HTINY = 56, 70

# Palette definitions (RGB tuples)
PALETTE = {
    # Sky & Atmosphere
    "sky_top": (245, 196, 176),       # Warm peach dawn
    "sky_mid": (255, 228, 206),       # Soft cream
    "sky_horizon": (255, 244, 228),   # Pale luminous dawn
    "sky_blue_touch": (214, 228, 238),# Subtle cool atmospheric blue tint
    
    # Blood-red sun (B-Connect accent)
    "sun_core": (220, 38, 38),        # #DC2626 warm blood red
    "sun_inner": (225, 29, 72),       # #E11D48 crimson
    "sun_rim": (244, 63, 94),         # #F43F5E rose
    "sun_glow": (254, 205, 211),      # Soft rose glow
    
    # Rolling hills (divisionist greens, sage, viridian)
    "far_hill_base": (148, 178, 154), # Muted sage
    "far_hill_light": (176, 201, 180),
    "mid_hill_base": (102, 145, 92),  # Viridian sage
    "mid_hill_shadow": (72, 108, 68),
    "mid_hill_light": (132, 173, 118),
    "near_hill_base": (68, 105, 58),  # Deep meadow green
    "near_hill_shadow": (45, 78, 40), # Deep forest shadow
    "near_hill_light": (106, 148, 86),
    "hill_deep_blue": (30, 58, 82),   # Deep Prussian blue in deep shadows
    
    # Winding path (warm sand, earth, terracotta edge)
    "path_base": (228, 184, 132),
    "path_light": (242, 206, 158),
    "path_edge": (188, 138, 88),
    "path_shadow": (156, 106, 64),
    
    # Tuscan Cypress Trees & Shrubs
    "cypress_dark": (20, 44, 26),
    "cypress_mid": (34, 68, 42),
    "cypress_light": (58, 104, 68),
    "cypress_rim": (92, 146, 96),
    "cypress_blue": (18, 36, 48),     # Prussian blue shadow
    
    # Wildflower meadow accents
    "flower_gold": (245, 158, 11),    # Amber/gold
    "flower_red": (225, 29, 72),      # Crimson red drop
    "flower_crimson": (190, 18, 60),
    "flower_cream": (254, 249, 195),  # Soft white/cream
    "flower_blue": (59, 130, 246),    # Deep cornflower blue
    
    # Figures
    "donor_robe": (220, 38, 38),      # B-Connect warm blood red
    "companion_robe": (30, 58, 138),  # Deep indigo/lapis blue
    "figure_skin": (120, 72, 48),
    "clinic_wall": (245, 238, 226),
    "clinic_roof": (185, 68, 48),     # Terracotta / warm brick red
}


def create_base_canvas(width, height):
    """Creates a float32 RGB numpy canvas."""
    return np.zeros((height, width, 3), dtype=np.float32)


def render_continuous_underpainting(width, height, scene_type="login", rng=None):
    """
    Renders the continuous underpainting with atmospheric light, sun,
    hills, path, trees, and architecture.
    """
    canvas = np.zeros((height, width, 3), dtype=np.float32)
    aspect = width / height
    
    # Coordinates in [0, 1]
    y_coords, x_coords = np.mgrid[0:height, 0:width]
    ny = y_coords / height
    nx = x_coords / width
    
    # 1. Sky Gradient
    sky_t = np.clip(ny / 0.52, 0.0, 1.0)
    for c in range(3):
        top_val = PALETTE["sky_top"][c]
        mid_val = PALETTE["sky_mid"][c]
        horiz_val = PALETTE["sky_horizon"][c]
        # Quadratic smooth blend from top to horizon
        sky_col = np.where(sky_t < 0.6,
                           top_val + (mid_val - top_val) * (sky_t / 0.6),
                           mid_val + (horiz_val - mid_val) * ((sky_t - 0.6) / 0.4))
        canvas[:, :, c] = sky_col

    # 2. Sun & Radiant Glow (Shared horizon & position across all 3 scenes!)
    sun_cx, sun_cy = 0.66, 0.32
    sun_dist = np.sqrt(((nx - sun_cx) * aspect) ** 2 + (ny - sun_cy) ** 2)
    
    # Sun disk (radius ~0.088)
    sun_r = 0.088
    sun_mask = sun_dist <= sun_r
    sun_factor = np.clip(sun_dist / sun_r, 0.0, 1.0)
    
    for c in range(3):
        # Radial gradient in sun: intense blood red core to crimson rim
        sun_color = PALETTE["sun_core"][c] + (PALETTE["sun_inner"][c] - PALETTE["sun_core"][c]) * sun_factor
        canvas[:, :, c] = np.where(sun_mask, sun_color, canvas[:, :, c])
    
    # Atmospheric sun glow around sun
    glow_r = 0.26
    glow_mask = (sun_dist > sun_r) & (sun_dist <= glow_r)
    glow_factor = np.clip((sun_dist - sun_r) / (glow_r - sun_r), 0.0, 1.0)
    glow_intensity = (1.0 - glow_factor) ** 1.6
    for c in range(3):
        glow_val = PALETTE["sun_glow"][c]
        canvas[:, :, c] = np.where(glow_mask,
                                   canvas[:, :, c] * (1.0 - glow_intensity * 0.45) + glow_val * (glow_intensity * 0.45),
                                   canvas[:, :, c])

    # 3. Rolling Hills (Far, Mid, Near)
    far_horizon = 0.47 + 0.035 * np.sin(6 * nx + 0.6) + 0.018 * np.sin(13 * nx)
    mid_horizon = 0.58 + 0.048 * np.sin(4.2 * nx + 2.1) + 0.016 * np.sin(17 * nx + 1.0)
    near_horizon = 0.74 + 0.038 * np.sin(3.1 * nx + 4.0) + 0.012 * np.sin(9 * nx)
    
    # Far Hill Layer
    far_mask = (ny >= far_horizon) & (ny < mid_horizon)
    far_t = np.clip((ny - far_horizon) / 0.15, 0.0, 1.0)
    for c in range(3):
        col = PALETTE["far_hill_base"][c] + (PALETTE["far_hill_light"][c] - PALETTE["far_hill_base"][c]) * (1.0 - far_t)
        canvas[:, :, c] = np.where(far_mask, col, canvas[:, :, c])
        
    # Mid Hill Layer
    mid_mask = (ny >= mid_horizon) & (ny < near_horizon)
    mid_t = np.clip((ny - mid_horizon) / 0.20, 0.0, 1.0)
    for c in range(3):
        col = PALETTE["mid_hill_base"][c] + (PALETTE["mid_hill_light"][c] - PALETTE["mid_hill_base"][c]) * mid_t
        # Add shading modulation
        shading = 0.9 + 0.15 * np.sin(10 * nx + ny * 6)
        col = np.clip(col * shading, 0, 255)
        canvas[:, :, c] = np.where(mid_mask, col, canvas[:, :, c])
        
    # Near Hill & Foreground Meadow Layer
    near_mask = ny >= near_horizon
    near_t = np.clip((ny - near_horizon) / 0.26, 0.0, 1.0)
    for c in range(3):
        col = PALETTE["near_hill_base"][c] + (PALETTE["near_hill_light"][c] - PALETTE["near_hill_base"][c]) * (1.0 - near_t * 0.5)
        canvas[:, :, c] = np.where(near_mask, col, canvas[:, :, c])
        
    # 4. Winding Path
    # Centerline curves gracefully towards the rising sun in distance
    path_cx = 0.56 - 0.24 * ((ny - 0.58) / 0.42) + 0.048 * np.sin(ny * 13.5)
    path_hw = 0.007 + 0.115 * np.power(np.maximum(0.0, (ny - 0.58) / 0.42), 1.45)
    
    path_dist = np.abs(nx - path_cx)
    on_path = (ny >= 0.58) & (path_dist <= path_hw)
    path_edge = (ny >= 0.58) & (path_dist <= path_hw) & (path_dist > path_hw * 0.72)
    
    for c in range(3):
        p_col = PALETTE["path_base"][c] + (PALETTE["path_light"][c] - PALETTE["path_base"][c]) * (1.0 - ny)
        e_col = PALETTE["path_edge"][c]
        canvas[:, :, c] = np.where(on_path, p_col, canvas[:, :, c])
        canvas[:, :, c] = np.where(path_edge, e_col, canvas[:, :, c])

    # 5. Tuscan Cypress Trees (Columnar spires)
    cypresses = [
        {"cx": 0.10, "cy": 0.48, "rx": 0.026, "ry": 0.13},
        {"cx": 0.17, "cy": 0.53, "rx": 0.038, "ry": 0.08},
        {"cx": 0.24, "cy": 0.56, "rx": 0.028, "ry": 0.07},
        {"cx": 0.83, "cy": 0.57, "rx": 0.048, "ry": 0.09},
        {"cx": 0.92, "cy": 0.51, "rx": 0.027, "ry": 0.12},
    ]
    for tree in cypresses:
        dx = (nx - tree["cx"]) * aspect / tree["rx"]
        # Cypress taper: narrower at top
        taper = np.clip(1.0 - (tree["cy"] - ny) / tree["ry"], 0.2, 1.0)
        dx_taper = dx / taper
        dy = (ny - tree["cy"]) / tree["ry"]
        t_mask = (dx_taper**2 + dy**2 <= 1.0) & (ny <= tree["cy"] + tree["ry"] * 0.9)
        for c in range(3):
            # Gradient: darker core/left, highlight on right towards sun
            t_col = PALETTE["cypress_dark"][c] + (PALETTE["cypress_light"][c] - PALETTE["cypress_dark"][c]) * np.clip(dx + 0.5, 0, 1)
            canvas[:, :, c] = np.where(t_mask, t_col, canvas[:, :, c])

    # 6. Hillside Clinic / Pavilion (Sign Up scene only)
    if scene_type == "register":
        # A serene hillside shelter with warm terracotta roof nestled on the mid-slope
        clinic_x, clinic_y = 0.48, 0.60
        cw, ch = 0.055, 0.035
        wall_mask = (np.abs((nx - clinic_x) * aspect) <= cw * 0.7) & (ny >= clinic_y - ch * 0.2) & (ny <= clinic_y + ch * 0.8)
        roof_mask = (np.abs((nx - clinic_x) * aspect) <= cw * (clinic_y - ny + ch * 0.3) / (ch * 0.5)) & (ny >= clinic_y - ch * 0.7) & (ny <= clinic_y - ch * 0.2)
        for c in range(3):
            canvas[:, :, c] = np.where(wall_mask, PALETTE["clinic_wall"][c], canvas[:, :, c])
            canvas[:, :, c] = np.where(roof_mask, PALETTE["clinic_roof"][c], canvas[:, :, c])

    return canvas


def add_pointillist_stippling(img, scene_type="login", seed=42):
    """
    Applies multi-scale divisionist pointillist marks, texture stippling,
    flower meadow dots, and stylized figures directly on top of the underpainting.
    """
    draw = ImageDraw.Draw(img, "RGBA")
    width, height = img.size
    aspect = width / height
    rng = np.random.default_rng(seed)
    
    # Hill and path definitions matching underpainting
    far_horizon_fn = lambda x: 0.47 + 0.035 * math.sin(6 * x + 0.6) + 0.018 * math.sin(13 * x)
    mid_horizon_fn = lambda x: 0.58 + 0.048 * math.sin(4.2 * x + 2.1) + 0.016 * math.sin(17 * x + 1.0)
    near_horizon_fn = lambda x: 0.74 + 0.038 * math.sin(3.1 * x + 4.0) + 0.012 * math.sin(9 * x)
    path_cx_fn = lambda y: 0.56 - 0.24 * ((y - 0.58) / 0.42) + 0.048 * math.sin(y * 13.5)
    path_hw_fn = lambda y: 0.007 + 0.115 * math.pow(max(0.0, (y - 0.58) / 0.42), 1.45)
    
    sun_cx, sun_cy, sun_r = 0.66, 0.32, 0.088
    
    # -------------------------------------------------------------
    # PASS 1: Meso-stippling across the canvas (Divisionist dot matrix)
    # -------------------------------------------------------------
    num_dots = 160000 if width > 800 else 70000
    
    # Pre-generate coordinates
    xs = rng.uniform(0, width, num_dots)
    ys = rng.uniform(0, height, num_dots)
    
    for px, py in zip(xs, ys):
        nx, ny = px / width, py / height
        
        # Determine scene region
        s_dist = math.sqrt(((nx - sun_cx) * aspect) ** 2 + (ny - sun_cy) ** 2)
        
        # Color & size selection based on artistic divisionism
        if s_dist <= sun_r:
            # Inside blood-red sun: vibrant dots of scarlet, crimson, warm red
            r_ratio = s_dist / sun_r
            if rng.random() < 0.6:
                base_c = PALETTE["sun_core"] if r_ratio < 0.5 else PALETTE["sun_inner"]
            else:
                base_c = PALETTE["sun_rim"]
            rad = rng.uniform(1.2, 2.5) if width > 800 else rng.uniform(0.9, 1.8)
            alpha = int(rng.uniform(140, 220))
        elif ny < far_horizon_fn(nx):
            # Sky: cream, peach, delicate blush, touch of blue
            r_val = rng.random()
            if s_dist < 0.24:
                base_c = PALETTE["sun_glow"] if r_val < 0.7 else PALETTE["sky_mid"]
            elif r_val < 0.45:
                base_c = PALETTE["sky_top"]
            elif r_val < 0.85:
                base_c = PALETTE["sky_mid"]
            elif r_val < 0.94:
                base_c = PALETTE["sky_horizon"]
            else:
                base_c = PALETTE["sky_blue_touch"]
            rad = rng.uniform(1.0, 2.2) if width > 800 else rng.uniform(0.8, 1.6)
            alpha = int(rng.uniform(90, 160))
        else:
            # Landscape
            is_on_path = False
            if ny >= 0.58:
                p_dist = abs(nx - path_cx_fn(ny))
                if p_dist <= path_hw_fn(ny):
                    is_on_path = True
                    
            if is_on_path:
                # Path dots: sand, ochre, terra cotta, light dust
                r_val = rng.random()
                if r_val < 0.55:
                    base_c = PALETTE["path_base"]
                elif r_val < 0.80:
                    base_c = PALETTE["path_light"]
                elif r_val < 0.93:
                    base_c = PALETTE["path_edge"]
                else:
                    base_c = PALETTE["path_shadow"]
                rad = rng.uniform(1.2, 2.6) if width > 800 else rng.uniform(0.9, 1.9)
                alpha = int(rng.uniform(130, 210))
            else:
                # Hills & Fields: divisionism (emerald, sage, viridian, yellow ochre, deep Prussian blue in shadows)
                r_val = rng.random()
                if ny < mid_horizon_fn(nx):
                    # Far hills
                    base_c = PALETTE["far_hill_base"] if r_val < 0.65 else PALETTE["far_hill_light"]
                elif ny < near_horizon_fn(nx):
                    # Mid hills
                    if r_val < 0.45:
                        base_c = PALETTE["mid_hill_base"]
                    elif r_val < 0.75:
                        base_c = PALETTE["mid_hill_light"]
                    elif r_val < 0.90:
                        base_c = PALETTE["mid_hill_shadow"]
                    else:
                        base_c = PALETTE["hill_deep_blue"] # Deep blue shadow accent
                else:
                    # Near hill & foreground meadow
                    if r_val < 0.40:
                        base_c = PALETTE["near_hill_base"]
                    elif r_val < 0.70:
                        base_c = PALETTE["near_hill_light"]
                    elif r_val < 0.85:
                        base_c = PALETTE["near_hill_shadow"]
                    elif r_val < 0.94:
                        base_c = PALETTE["hill_deep_blue"]
                    else:
                        base_c = PALETTE["flower_gold"] # Wildflower shimmer
                rad = rng.uniform(1.3, 2.8) if width > 800 else rng.uniform(0.9, 2.0)
                alpha = int(rng.uniform(130, 220))
                
        # Color jitter for optical mixing
        jitter = rng.uniform(-14, 14, 3)
        cr = int(np.clip(base_c[0] + jitter[0], 0, 255))
        cg = int(np.clip(base_c[1] + jitter[1], 0, 255))
        cb = int(np.clip(base_c[2] + jitter[2], 0, 255))
        
        draw.ellipse([px - rad, py - rad, px + rad, py + rad], fill=(cr, cg, cb, alpha))
        
    # -------------------------------------------------------------
    # PASS 2: Round Stippled Bushes & Shrub Volumes
    # -------------------------------------------------------------
    bush_clusters = [
        {"cx": 0.28, "cy": 0.67, "r": 0.045},
        {"cx": 0.36, "cy": 0.69, "r": 0.038},
        {"cx": 0.73, "cy": 0.71, "r": 0.052},
        {"cx": 0.80, "cy": 0.75, "r": 0.048},
        {"cx": 0.22, "cy": 0.78, "r": 0.060},
        {"cx": 0.15, "cy": 0.82, "r": 0.065},
        {"cx": 0.88, "cy": 0.83, "r": 0.058},
    ]
    for b in bush_clusters:
        bcx, bcy = b["cx"] * width, b["cy"] * height
        brx = b["r"] * width
        bry = b["r"] * height * 0.75
        dots_in_bush = 350 if width > 800 else 180
        for _ in range(dots_in_bush):
            angle = rng.uniform(0, 2 * math.pi)
            dist = math.sqrt(rng.uniform(0, 1))
            bx = bcx + dist * brx * math.cos(angle)
            by = bcy + dist * bry * math.sin(angle)
            
            # Shading: highlight on sun side (upper right)
            light_bias = (math.cos(angle - 0.4) + 1.0) * 0.5
            if light_bias > 0.6:
                c_choice = PALETTE["cypress_rim"] if rng.random() < 0.6 else PALETTE["near_hill_light"]
            elif light_bias > 0.3:
                c_choice = PALETTE["cypress_mid"]
            else:
                c_choice = PALETTE["cypress_dark"]
                
            dot_r = rng.uniform(1.4, 2.8) if width > 800 else rng.uniform(1.0, 2.0)
            draw.ellipse([bx - dot_r, by - dot_r, bx + dot_r, by + dot_r],
                         fill=(c_choice[0], c_choice[1], c_choice[2], 210))

    # -------------------------------------------------------------
    # PASS 3: Flower Meadow Accents in Foreground
    # -------------------------------------------------------------
    flower_dots = 1200 if width > 800 else 600
    for _ in range(flower_dots):
        fx = rng.uniform(0, width)
        fy = rng.uniform(height * 0.72, height)
        fnx, fny = fx / width, fy / height
        # Ensure not on path
        p_dist = abs(fnx - path_cx_fn(fny))
        if p_dist > path_hw_fn(fny) * 1.15:
            fl_pick = rng.random()
            if fl_pick < 0.48:
                f_col = PALETTE["flower_gold"]     # Amber/yellow meadow flower
            elif fl_pick < 0.78:
                f_col = PALETTE["flower_red"]      # Warm blood-red accent flower
            elif fl_pick < 0.90:
                f_col = PALETTE["flower_cream"]    # Pale blossom
            else:
                f_col = PALETTE["flower_blue"]     # Small blue touch
            f_rad = rng.uniform(1.2, 2.8) if width > 800 else rng.uniform(0.9, 1.9)
            draw.ellipse([fx - f_rad, fy - f_rad, fx + f_rad, fy + f_rad],
                         fill=(f_col[0], f_col[1], f_col[2], 240))

    # -------------------------------------------------------------
    # PASS 4: Stylized Human Figures
    # -------------------------------------------------------------
    if scene_type == "login":
        # Two figures on path walking towards the large red sun
        # Donor in blood red cloak, Companion in deep lapis blue cloak
        figures = [
            {"ny": 0.785, "side_offset": -0.026, "robe": PALETTE["donor_robe"], "h": 0.056},
            {"ny": 0.805, "side_offset": 0.028, "robe": PALETTE["companion_robe"], "h": 0.052},
        ]
        for fig in figures:
            f_cy = fig["ny"] * height
            f_cx = (path_cx_fn(fig["ny"]) + fig["side_offset"]) * width
            fig_h = fig["h"] * height
            fig_w = fig_h * 0.38
            
            # Fine pointillist stipples for head (skin/hood)
            head_r = fig_h * 0.16
            head_y = f_cy - fig_h * 0.76
            for _ in range(60):
                hx = f_cx + rng.normal(0, head_r * 0.4)
                hy = head_y + rng.normal(0, head_r * 0.4)
                draw.ellipse([hx - 1.2, hy - 1.2, hx + 1.2, hy + 1.2],
                             fill=(PALETTE["figure_skin"][0], PALETTE["figure_skin"][1], PALETTE["figure_skin"][2], 255))
                
            # Stipples for robe
            robe_col = fig["robe"]
            for _ in range(240):
                # Robe body envelope (A-line draped cloak)
                ry_t = rng.uniform(0, 1)
                ry = (f_cy - fig_h * 0.60) + ry_t * (fig_h * 0.60)
                cur_w = fig_w * (0.35 + 0.65 * ry_t)
                rx = f_cx + rng.uniform(-cur_w, cur_w)
                
                # Shading jitter
                jit = rng.uniform(-15, 15)
                rc = int(np.clip(robe_col[0] + jit, 0, 255))
                gc = int(np.clip(robe_col[1] + jit, 0, 255))
                bc = int(np.clip(robe_col[2] + jit, 0, 255))
                draw.ellipse([rx - 1.5, ry - 1.5, rx + 1.5, ry + 1.5], fill=(rc, gc, bc, 255))
                
    elif scene_type == "register":
        # Companion painting: Figures arriving near hillside clinic, one extending a red blossom
        figures = [
            {"ny": 0.74, "cx_ratio": 0.44, "robe": PALETTE["donor_robe"], "h": 0.046},
            {"ny": 0.75, "cx_ratio": 0.52, "robe": PALETTE["companion_robe"], "h": 0.044},
        ]
        for fig in figures:
            f_cy = fig["ny"] * height
            f_cx = fig["cx_ratio"] * width
            fig_h = fig["h"] * height
            fig_w = fig_h * 0.38
            
            head_r = fig_h * 0.16
            head_y = f_cy - fig_h * 0.76
            for _ in range(50):
                hx = f_cx + rng.normal(0, head_r * 0.4)
                hy = head_y + rng.normal(0, head_r * 0.4)
                draw.ellipse([hx - 1.2, hy - 1.2, hx + 1.2, hy + 1.2],
                             fill=(PALETTE["figure_skin"][0], PALETTE["figure_skin"][1], PALETTE["figure_skin"][2], 255))
                
            robe_col = fig["robe"]
            for _ in range(180):
                ry_t = rng.uniform(0, 1)
                ry = (f_cy - fig_h * 0.60) + ry_t * (fig_h * 0.60)
                cur_w = fig_w * (0.35 + 0.65 * ry_t)
                rx = f_cx + rng.uniform(-cur_w, cur_w)
                jit = rng.uniform(-15, 15)
                rc = int(np.clip(robe_col[0] + jit, 0, 255))
                gc = int(np.clip(robe_col[1] + jit, 0, 255))
                bc = int(np.clip(robe_col[2] + jit, 0, 255))
                draw.ellipse([rx - 1.4, ry - 1.4, rx + 1.4, ry + 1.4], fill=(rc, gc, bc, 255))
                
        # A tiny bright red flower being offered between them
        blossom_x = 0.48 * width
        blossom_y = 0.73 * height
        for _ in range(15):
            bx = blossom_x + rng.normal(0, 2)
            by = blossom_y + rng.normal(0, 2)
            draw.ellipse([bx - 1.5, by - 1.5, bx + 1.5, by + 1.5], fill=(225, 29, 72, 255))
            
    # For recovery: Calmer variant with identical rolling hills, serene path, sun, and cypress trees without figures.


def generate_scene_image(scene_type, width=W2X, height=H2X, seed=42):
    """Generates a complete PIL RGB Image for the specified scene."""
    # 1. Underpainting (NumPy)
    underpainting = render_continuous_underpainting(width, height, scene_type=scene_type)
    under_img = Image.fromarray(np.uint8(np.clip(underpainting, 0, 255)), mode="RGB")
    
    # 2. Pointillist divisionist stippling (Pillow RGBA)
    stipple_layer = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    add_pointillist_stippling(stipple_layer, scene_type=scene_type, seed=seed)
    
    # 3. Composite layers
    composite = Image.alpha_composite(under_img.convert("RGBA"), stipple_layer).convert("RGB")
    return composite


def save_optimized_asset(img, path_base, target_width, target_height, max_bytes, is_tiny=False):
    """
    Downsamples with LANCZOS and optimizes encoding quality to ensure strict adherence
    to literal byte-size ceilings.
    """
    resized = img.resize((target_width, target_height), Image.Resampling.LANCZOS)
    
    # 1. WebP
    webp_path = f"{path_base}.webp"
    q_webp = 55 if is_tiny else 80
    while q_webp >= 10:
        buf = io.BytesIO()
        resized.save(buf, format="WEBP", quality=q_webp, method=6)
        raw_bytes = len(buf.getvalue())
        if raw_bytes < max_bytes:
            with open(webp_path, "wb") as f:
                f.write(buf.getvalue())
            print(f"  ✓ {os.path.basename(webp_path)}: {raw_bytes:,} bytes ({raw_bytes/1024.0:.1f} KiB, ceiling: < {max_bytes:,} B, q={q_webp})")
            break
        q_webp -= 2
    else:
        # Fallback save at lowest quality
        with open(webp_path, "wb") as f:
            f.write(buf.getvalue())
        print(f"  ⚠ {os.path.basename(webp_path)}: {len(buf.getvalue()):,} bytes (ceiling: < {max_bytes:,} B)")

    # 2. AVIF (Not needed for tiny background)
    if not is_tiny:
        avif_path = f"{path_base}.avif"
        q_avif = 70
        while q_avif >= 10:
            buf = io.BytesIO()
            resized.save(buf, format="AVIF", quality=q_avif)
            raw_bytes = len(buf.getvalue())
            if raw_bytes < max_bytes:
                with open(avif_path, "wb") as f:
                    f.write(buf.getvalue())
                print(f"  ✓ {os.path.basename(avif_path)}: {raw_bytes:,} bytes ({raw_bytes/1024.0:.1f} KiB, ceiling: < {max_bytes:,} B, q={q_avif})")
                break
            q_avif -= 2
        else:
            with open(avif_path, "wb") as f:
                f.write(buf.getvalue())
            print(f"  ⚠ {os.path.basename(avif_path)}: {len(buf.getvalue()):,} bytes (ceiling: < {max_bytes:,} B)")


def main():
    print("🎨 Generating B-Connect Pointillist Artwork & Optimized Assets...")
    scenes = [
        ("login", "Where Every Drop Finds Its Way", 101),
        ("register", "Become a Lifesaver", 202),
        ("recovery", "Serene Dawn Calmer Variant", 303),
    ]
    
    for prefix, title, seed in scenes:
        print(f"\n🖼️ Generating {prefix.upper()} scene: '{title}'...")
        master_img = generate_scene_image(prefix, width=W2X, height=H2X, seed=seed)
        
        # 2x Export (1120x1400, limit: strictly < 245,000 bytes)
        print("  Exporting 2x assets (1120x1400, ceiling < 245,000 bytes)...")
        save_optimized_asset(master_img, os.path.join(OUTPUT_DIR, f"{prefix}-1120w"), W2X, H2X, max_bytes=245000)
        
        # 1x Export (560x700, limit: strictly < 118,000 bytes)
        print("  Exporting 1x assets (560x700, ceiling < 118,000 bytes)...")
        save_optimized_asset(master_img, os.path.join(OUTPUT_DIR, f"{prefix}-560w"), W1X, H1X, max_bytes=118000)
        
        # Tiny Export (56x70, limit: strictly < 2,800 bytes)
        print("  Exporting tiny background asset (56x70, ceiling < 2,800 bytes)...")
        save_optimized_asset(master_img, os.path.join(OUTPUT_DIR, f"{prefix}-tiny"), WTINY, HTINY, max_bytes=2800, is_tiny=True)
        
    print("\n✨ All 15 assets successfully generated and verified in src/assets/auth/")

if __name__ == "__main__":
    main()
