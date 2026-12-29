// Divide the space around the enlarged slice into as many mounts as there are channels.
export function mounts(aspect, count, phone) {
  const center = (phone ? .52 : .71) * aspect, side = Math.min(.54, aspect * .5);
  const left = center - side/2, top = .5 - side/2;
  const focus = {x:left,y:top,w:side,h:side};
  const cells = [
    {x:0,y:0,w:left,h:1}, {x:left+side,y:0,w:aspect-left-side,h:1},
    {x:left,y:0,w:side,h:top}, {x:left,y:top+side,w:side,h:1-top-side},
  ];
  while (cells.length < count-1) {
    cells.sort((a,b) => b.w*b.h-a.w*a.h);
    const a = cells.shift(), b = {...a};
    if (a.w > a.h) { a.w *= .5; b.x += a.w; b.w = a.w; }
    else { a.h *= .5; b.y += a.h; b.h = a.h; }
    cells.push(a,b);
  }
  return [focus,...cells];
}
