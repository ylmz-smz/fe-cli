import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './starter.css';

export const metadata: Metadata = {
  title: 'fe-kit 项目开发指南',
  description: '项目目录职责与开发规范',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
