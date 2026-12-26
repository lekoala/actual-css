# Lightbox

Open links to images full screen, with swipe, arrow keys and captions, from a recipe you copy into your project.

**Related terms:** image viewer, image gallery, photo viewer, slideshow, zoom on click.

[Open the demo](../../demo/templates/lightbox.html) ·
[View source](https://github.com/lekoala/actual-css/blob/master/demo/templates/lightbox.html)

The gallery is ordinary HTML: links to images, in any layout.

```html
<div class="grid" data-lightbox>
  <a href="cart.jpg">
    <img src="cart-thumb.jpg" alt="Ramen cart on a rainy street">
  </a>
  <a href="bowl.jpg">
    <img src="bowl-thumb.jpg" alt="Bowl of ramen">
  </a>
</div>
```

Without JavaScript, each link opens its image.

## Usage

Copy the `.lightbox` rules and the last script of the demo, and load
`actual-css/js/dialog` or the full runtime. `data-lightbox` belongs to the
recipe, not to the framework.

- Each `data-lightbox` element is one group. A group of one link shows no count
  and no side buttons.
- The thumbnail's `alt` describes the full image too.
- For a caption, wrap the link in a `<figure>` with a `<figcaption>`.
- Links added or replaced by the server need no setup.
- Translate the strings in the script's `LABELS` object.

## How it is built

- One [`.modal`](../components/dialog.md) serves every gallery on the page. The
  dialog runtime owns its close button and Escape.
- A [`.scroll-snap`](../layout/scroll-snap.md) rail holds one slide per link, so
  the swipe is the browser's own.
- A view transition grows the image out of its thumbnail, and back into the
  thumbnail of the last image seen, which receives focus. Without support, or
  with reduced motion, the viewer opens without the zoom.

Pinch to zoom is out of scope: use a dedicated library such as
[PhotoSwipe](https://photoswipe.com/) when a picture needs inspecting.
