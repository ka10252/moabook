import { motion } from 'framer-motion';
import { UploadBookForm } from './UploadBookForm';
import { ScrollArea } from '@/components/ui/scroll-area';

interface UploadPageProps {
  /** 등록 성공 후 호출 (메인 책장으로 이동) */
  onUploaded?: () => void;
}

export const UploadPage = ({ onUploaded }: UploadPageProps) => {
  // 첫 진입 안내 팝업은 없앴다 — 폼이 충분히 직관적이라(제목 검색 자동완성) 별도 설명이 불필요.
  return (
    <ScrollArea className="h-full">
      <div className="px-5 pt-5 pb-8">
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-5"
        >
          <p className="eyebrow">ADD A BOOK</p>
          <h1 className="font-display text-[30px] font-medium leading-none tracking-tight text-foreground mt-1">
            책 등록하기
          </h1>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <UploadBookForm onUploaded={onUploaded} />
        </motion.div>
      </div>
    </ScrollArea>
  );
};
