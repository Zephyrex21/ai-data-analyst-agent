export function PanelDivider({width, setWidth}: {width:number; setWidth:(n:number)=>void}) {
  function resize(value: number) {
    setWidth(Math.max(220, Math.min(440, value)));
  }
  return <div className="panel-divider" role="separator" tabIndex={0}
    aria-orientation="vertical" aria-label="Dataset sidebar width"
    aria-valuenow={width} aria-valuemin={220} aria-valuemax={440}
    onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)}
    onPointerMove={e => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) resize(e.clientX);
    }}
    onDoubleClick={() => resize(280)}
    onKeyDown={e => {
      const next = {ArrowLeft:width-16,ArrowRight:width+16,Home:220,End:440}[e.key];
      if (next !== undefined) { e.preventDefault(); resize(next); }
    }}/>;
}
