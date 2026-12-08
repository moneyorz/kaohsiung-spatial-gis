import type { LucideIcon } from 'lucide-react';
import { Flame, Layers, Target } from 'lucide-react';
import type { FeatureModuleId } from '../core/map/mapTypes';

export interface FeatureDescriptor {
  id: FeatureModuleId;
  name: string;
  shortDesc: string;
  folder: string;
  icon: LucideIcon;
  status: 'active' | 'ready';
}

/**
 * Central Feature Module Registry.
 * Every independent spatial analysis module lives in its own folder under src/features/<id>/
 * and registers here so the AppShell can mount & switch between them cleanly.
 */
export const FEATURE_MODULES: FeatureDescriptor[] = [
  {
    id: 'choropleth',
    name: '面量圖',
    shortDesc: '行政區分級著色、Excel 匯入、自動拉線標籤與局部出圖',
    folder: 'src/features/choropleth/',
    icon: Layers,
    status: 'active',
  },
  {
    id: 'heatmap',
    name: '熱力圖',
    shortDesc: '多演算法熱力分析（KDE 四核函數 / 六角蜂巢 / 方格網格）、自動頻寬推薦與街道圖對照',
    folder: 'src/features/heatmap/',
    icon: Flame,
    status: 'active',
  },
  {
    id: 'buffer',
    name: '環域分析',
    shortDesc: '準備中...',
    folder: 'src/features/buffer/',
    icon: Target,
    status: 'ready',
  },
];
