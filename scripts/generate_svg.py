import os
import base64
from PIL import Image

def generate_svg():
    png_path = 'assets/img/brand/bizzflow-logo.png'
    with open(png_path, 'rb') as f:
        b64_data = base64.b64encode(f.read()).decode('utf-8')

    svg_content = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 925 280" width="100%" height="100%">
  <title>BizzFlow POS</title>
  <defs>
    <linearGradient id="bfGreenGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#30b349"/>
      <stop offset="100%" stop-color="#07a950"/>
    </linearGradient>
    <linearGradient id="bfDarkGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0e423e"/>
      <stop offset="100%" stop-color="#082725"/>
    </linearGradient>
  </defs>
  <image href="data:image/png;base64,{b64_data}" x="0" y="0" width="925" height="280" preserveAspectRatio="xMidYMid meet" />
</svg>'''

    with open('assets/img/brand/bizzflow-logo.svg', 'w', encoding='utf-8') as f:
        f.write(svg_content)
    print("Created assets/img/brand/bizzflow-logo.svg")

    # Also create compact mark SVG for favicon / app icon
    # Compact mark uses the shopping cart + Bizz speed motif
    # Or clean vector mark
    mark_svg = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <defs>
    <linearGradient id="markGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#30b349"/>
      <stop offset="100%" stop-color="#07a950"/>
    </linearGradient>
    <linearGradient id="markDark" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0e423e"/>
      <stop offset="100%" stop-color="#082725"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="14" fill="#0a3432"/>
  <!-- Speed lines -->
  <path d="M10 22 h10 a2 2 0 0 1 0 4 h-10 a2 2 0 0 1 0 -4 z" fill="url(#markGrad)"/>
  <path d="M7 29 h12 a2 2 0 0 1 0 4 h-12 a2 2 0 0 1 0 -4 z" fill="url(#markGrad)"/>
  <path d="M11 36 h8 a2 2 0 0 1 0 4 h-8 a2 2 0 0 1 0 -4 z" fill="url(#markGrad)"/>
  <!-- Shopping Cart Symbol -->
  <path d="M22 18 h6 l4 16 h18 l4 -12 h-24" fill="none" stroke="url(#markGrad)" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
  <!-- Cart grid lines -->
  <line x1="36" y1="22" x2="33" y2="34" stroke="url(#markGrad)" stroke-width="2" stroke-linecap="round"/>
  <line x1="43" y1="22" x2="41" y2="34" stroke="url(#markGrad)" stroke-width="2" stroke-linecap="round"/>
  <line x1="30" y1="28" x2="51" y2="28" stroke="url(#markGrad)" stroke-width="2"/>
  <!-- Cart wheels -->
  <circle cx="34" cy="44" r="3.5" fill="#30b349"/>
  <circle cx="48" cy="44" r="3.5" fill="#30b349"/>
</svg>'''

    with open('assets/img/brand/bizzflow-mark.svg', 'w', encoding='utf-8') as f:
        f.write(mark_svg)
    print("Created assets/img/brand/bizzflow-mark.svg")

    with open('assets/img/icons/icon.svg', 'w', encoding='utf-8') as f:
        f.write(mark_svg)
    print("Updated assets/img/icons/icon.svg")

if __name__ == '__main__':
    generate_svg()
