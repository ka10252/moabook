import { BookOpen, Search, Upload, Users, User } from 'lucide-react';
import { motion } from 'framer-motion';

type NavItem = 'shelf' | 'wishlist' | 'upload' | 'community' | 'profile';

interface BottomNavProps {
  activeTab: NavItem;
  onTabChange: (tab: NavItem) => void;
}

const navItems = [
  { id: 'shelf' as NavItem, icon: BookOpen, label: '책장' },
  { id: 'wishlist' as NavItem, icon: Search, label: '위시리스트' },
  { id: 'upload' as NavItem, icon: Upload, label: '등록' },
  { id: 'community' as NavItem, icon: Users, label: '커뮤니티' },
  { id: 'profile' as NavItem, icon: User, label: '프로필' },
];

export const BottomNav = ({ activeTab, onTabChange }: BottomNavProps) => {
  return (
    /* 안전영역(홈 인디케이터)을 '아래 패딩'으로 밀지 않고 '바 높이'(min-h)에 포함시킨 뒤
       아이콘을 세로 중앙 정렬한다 → 아래에 큰 빈 띠 없이 위아래 균형 있게 놓인다.
       홈 인디케이터가 없는 기종(safe-bottom=0)에서는 그냥 56px 바에 중앙 정렬된다. */
    <nav
      className="nav-bar fixed bottom-0 left-0 right-0 z-40 flex items-center"
      style={{ minHeight: 'calc(3.5rem + var(--safe-bottom))' }}
    >
      <div className="flex items-center justify-around px-2 max-w-[520px] mx-auto w-full">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          
          return (
            // 활성 표시는 색(코랄)과 굵기로 충분하다. 점을 더하면 중복 신호다.
            <button
              key={item.id}
              // 온보딩 스포트라이트가 이 버튼을 실제로 조준한다
              data-onboarding={`nav-${item.id}`}
              className={`nav-item ${isActive ? 'active' : ''}`}
              onClick={() => onTabChange(item.id)}
            >
              <Icon className="w-5 h-5" strokeWidth={isActive ? 2.5 : 2} />
              <span className="text-[11px] font-medium">{item.label}</span>
            </button>
          );
        })}
      </div>
      
    </nav>
  );
};
