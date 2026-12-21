// 24-unit grid. Shape and text carry meaning even when faction colors are disabled.
export const marks = {
 power:'M14 2 4 14h7l-1 8 10-13h-7z',
 doom:'M4 3h16M4 21h16M6 3c0 6 3 8 6 9-4 1-6 4-6 9M18 3c0 6-3 8-6 9 4 1 6 4 6 9M8 7h8M9 19l3-3 3 3',
 gate:'M2 21h20M4 21V10a8 8 0 0 1 16 0v11M8 21V10a4 4 0 0 1 8 0v11M12 2v4M2 12h5M17 12h5',
 sign:'M12 2l3 7 7 1-6 5 2 7-6-4-6 4 2-7-6-5 7-1zM10 13q2-3 4 0-2 3-4 0',
 book:'M12 6Q7 3 2 4v15q5-1 10 2 5-3 10-2V4q-5-1-10 2v15M5 9l4 1M15 10l4-1M5 13l4 1M15 14l4-1',
 move:'M3 19Q4 5 19 6M14 2l6 4-5 5M4 19a1 1 0 1 1-2 0 1 1 0 1 1 2 0M9 20h2m4 0h2',
 cult:'M3 21q3-1 4-6Q3 10 12 2q9 8 5 13 1 5 4 6zM9 12l3-4 3 4-3 4z',
 battle:'M4 3l4 1 12 16M14 19l6-5M20 3l-4 1L4 20M4 14l6 5M4 3l1 5 4 4M20 3l-1 5-4 4',
 summon:'M3 12q9-12 18 0-9 12-18 0M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M12 2v2M12 20v2M4 5l2 2M18 17l2 2M18 7l2-2M4 19l2-2',
 capture:'M5 8l2 12h10l2-12M2 8h20M9 8V5a3 3 0 0 1 6 0v3M10 12v5M14 12v5',
 awaken:'M3 7l5 5 4-10 4 10 5-5-3 12H6zM6 16h12M8 22h8',
 kill:'M4 4l16 16M4 20 20 4M12 2v4M12 18v4',
 pain:'M15 2 6 13h6l-3 9 9-12h-6z',
 miss:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M8 12h8',
 ritual:'M12 2 2 20h20zM7 11h10l-5 9z',
};
export type Mark=keyof typeof marks;
export const glyph=(m:Mark)=>`<svg class="glyph" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${marks[m]}"/></svg>`;
export function actionMark(title:string):Mark {
 if(title.includes('Gate'))return 'gate';
 const verbs:Record<string,Mark>={Move:'move',Summon:'summon',Recruit:'cult',Capture:'capture',Battle:'battle',Awaken:'awaken',Desecrate:'ritual'};
 return verbs[title.split(' ')[0]]||'book';
}
