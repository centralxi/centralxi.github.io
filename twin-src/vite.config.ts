import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages: https://centralxi.github.io/twin/
export default defineConfig({
  base: '/twin/',
  plugins: [react()],
  build: {
    outDir: '../twin',
    emptyOutDir: true,
    // vendor 묶음은 three.js·react-dom·@react-three/fiber 본체(gzip 약 320 KB)라 더 줄일 수 없음
    chunkSizeWarningLimit: 1300,
    rolldownOptions: {
      output: {
        // 잘 안 바뀌는 라이브러리를 따로 묶어 배포 후에도 브라우저 캐시를 다시 쓰게 함
        codeSplitting: {
          groups: [{ name: 'vendor', test: /node_modules/ }],
        },
      },
    },
  },
});
