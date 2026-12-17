// Reserve the floor position first, then distribute the remaining beams above.
export function rackBeamLevels(height,slots,loadHeight=0){
 const top=height-.1;
 if(slots===1)return [top];
 const first=Math.max(top/slots,1.1,loadHeight>0?loadHeight+.3:0);
 const step=(top-first)/(slots-1);
 return Array.from({length:slots},(_,i)=>first+step*i);
}

export function rackFloorFits(levels,loadHeight){
 return loadHeight>0&&levels.length>0&&Math.min(...levels)-.1>=loadHeight+.2-1e-9;
}

export function rackCanReserveFloor(height, slots, loadHeight=0) {
 return Number.isInteger(slots)&&slots>0&&height-.1-(slots-1)*.1>=Math.max(1.1,loadHeight>0?loadHeight+.3:0)-1e-9;
}
