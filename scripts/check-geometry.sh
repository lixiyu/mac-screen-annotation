#!/bin/bash
# Exercise the exact production helper, without creating any windows.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
{
  echo 'import Foundation'
  sed -n '/^func arrowCloseOrigin(/,/^}/p' "$here/Annotation.swift"
  cat <<'SWIFT'
let screen=CGSize(width:1512,height:982)
let from=CGPoint(x:500,y:500)
for (dx,dy) in [(100.0,0.0),(-100.0,0.0),(0.0,100.0),(0.0,-100.0),(100.0,100.0),(-100.0,100.0),(100.0,-100.0),(-100.0,-100.0)] {
    let to=CGPoint(x:from.x+dx,y:from.y+dy)
    let origin=arrowCloseOrigin(from:from,to:to,thickness:6,screen:screen)
    let cx=origin.x+12-from.x,cy=origin.y+12-from.y
    precondition(cx*dx+cy*dy < 0)
    precondition(abs(cx*dy-cy*dx)<0.001)
    precondition(hypot(cx,cy)>=20)
}
for (a,b) in [(CGPoint(x:0,y:300),CGPoint(x:100,y:300)),
              (CGPoint(x:1512,y:300),CGPoint(x:1412,y:300)),
              (CGPoint(x:400,y:0),CGPoint(x:400,y:100)),
              (CGPoint(x:400,y:982),CGPoint(x:400,y:882)),
              (CGPoint(x:0,y:0),CGPoint(x:100,y:100)),
              (CGPoint(x:1512,y:982),CGPoint(x:1400,y:880))] {
    let p=arrowCloseOrigin(from:a,to:b,thickness:6,screen:screen)
    precondition(p.x>=1 && p.y>=1 && p.x+24<=screen.width-1 && p.y+24<=screen.height-1)
}
print("Close geometry: 8 directions + 6 edge cases passed.")
SWIFT
} | /usr/bin/xcrun swift -
