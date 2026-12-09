type P = { size?: number };
const base = (size = 22) => ({ width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const });

export const Bookmark = ({ size }: P) => (<svg {...base(size)}><path d="M6 3.5h12v17l-6-4.2-6 4.2z" /></svg>);
export const Share = ({ size }: P) => (<svg {...base(size)}><path d="M12 15V3.5M7.5 8 12 3.5 16.5 8" /><path d="M5 12.5v7h14v-7" /></svg>);
export const More = ({ size }: P) => (<svg {...base(size)}><circle cx="12" cy="12" r="8.5" /><circle cx="8" cy="12" r=".6" fill="currentColor" /><circle cx="12" cy="12" r=".6" fill="currentColor" /><circle cx="16" cy="12" r=".6" fill="currentColor" /></svg>);
export const Pin = ({ size }: P) => (<svg {...base(size)}><path d="M12 21s6.5-6 6.5-11a6.5 6.5 0 1 0-13 0c0 5 6.5 11 6.5 11z" /><circle cx="12" cy="10" r="2.3" /></svg>);
export const Chevron = ({ size }: P) => (<svg {...base(size)}><path d="m9 5 7 7-7 7" /></svg>);
export const Bell = ({ size }: P) => (<svg {...base(size)}><path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></svg>);
export const Home = ({ size }: P) => (<svg {...base(size)} fill="currentColor"><path d="M3.5 11 12 4l8.5 7v9.5h-5.5v-6h-6v6H3.5z" /></svg>);
export const Search = ({ size }: P) => (<svg {...base(size)}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>);
export const User = ({ size }: P) => (<svg {...base(size)}><circle cx="12" cy="8" r="4" /><path d="M4.5 20.5c1.2-4 4-5.5 7.5-5.5s6.3 1.5 7.5 5.5" /></svg>);
export const Lock = ({ size }: P) => (<svg {...base(size)}><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></svg>);
export const Truck = ({ size }: P) => (<svg {...base(size)}><path d="M2.5 6.5h11v10h-11zM13.5 10h4l3 3.5v3h-7" /><circle cx="6.5" cy="17.5" r="1.8" /><circle cx="17" cy="17.5" r="1.8" /></svg>);
export const Shield = ({ size }: P) => (<svg {...base(size)}><path d="M12 3 4.5 6v5.5c0 4.5 3.2 8 7.5 9.5 4.3-1.5 7.5-5 7.5-9.5V6z" /><path d="m8.8 12 2.2 2.2 4.2-4.4" /></svg>);
export const Spark = ({ size }: P) => (<svg {...base(size)}><path d="M12 3.5 13.8 10 20.5 12l-6.7 2L12 20.5 10.2 14 3.5 12l6.7-2z" /></svg>);
export const Hand = ({ size }: P) => (<svg {...base(size)}><path d="M8 12V6.5a1.5 1.5 0 0 1 3 0V11M11 10.5V5a1.5 1.5 0 0 1 3 0v6M14 10.5V6.5a1.5 1.5 0 0 1 3 0V14c0 4-2.5 6.5-6 6.5-2.7 0-4.3-1.4-5.7-3.6L4 14.6a1.5 1.5 0 0 1 2.4-1.7L8 14.5" /></svg>);
export const Send = ({ size }: P) => (<svg {...base(size)}><path d="M12 19V5M6 11l6-6 6 6" /></svg>);
export const Leaf = ({ size }: P) => (<svg {...base(size)}><path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14z" /><path d="M5 19 13 11" /></svg>);
