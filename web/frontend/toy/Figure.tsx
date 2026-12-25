import { useState } from 'react';
import { shortID } from './names';

export function Face({ glyph, avatar }: { glyph: string; avatar?: string }) {
  const [failed, setFailed] = useState(false);
  return <span className="mask">{avatar && !failed ?
    <img src={avatar} referrerPolicy="no-referrer" alt="" onError={() => setFailed(true)} /> :
    <span>{[...shortID(glyph)][0]}</span>}</span>;
}
