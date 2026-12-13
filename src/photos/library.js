// 主题自带照片库：圣诞树上的六张挂饰照片与相册共用同一份清单，
// 换照片时只需替换 public/photos 下的 1.jpg ~ 6.jpg。
const base = import.meta.env.BASE_URL + 'photos/';
const themes = ['christmas', 'birthday'];

export const PHOTO_LIBRARY = [
  { id: 'memory-1', name: '照片 1', themes, url: base + '1.jpg' },
  { id: 'memory-2', name: '照片 2', themes, url: base + '2.jpg' },
  { id: 'memory-3', name: '照片 3', themes, url: base + '3.jpg' },
  { id: 'memory-4', name: '照片 4', themes, url: base + '4.jpg' },
  { id: 'memory-5', name: '照片 5', themes, url: base + '5.jpg' },
  { id: 'memory-6', name: '照片 6', themes, url: base + '6.jpg' },
];
