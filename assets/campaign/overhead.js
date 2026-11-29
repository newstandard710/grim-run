// Test the same outline used by the attack painter against the ordinary player box.
export function touchesOutline(box,points){
  const geom=Phaser.Geom;
  const rect=new geom.Rectangle(box.x,box.y,box.width,box.height);
  const polygon=new geom.Polygon(points);
  if(geom.Polygon.Contains(polygon,rect.centerX,rect.centerY))return true;
  const line=new geom.Line();
  return polygon.points.some((at,i,vertices)=>{
    const next=vertices[(i+1)%vertices.length];
    line.setTo(at.x,at.y,next.x,next.y);
    return geom.Intersects.LineToRectangle(line,rect);
  });
}
