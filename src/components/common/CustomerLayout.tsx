import { StoreFrame } from './MenuFrame';
import React, { useLayoutEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Header, Footer } from './Header';

export const CustomerLayout: React.FC = () => {
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    const previousRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    return () => { window.history.scrollRestoration = previousRestoration; };
  }, []);

  useLayoutEffect(() => {
    // New customer pages should not inherit the previous page's scroll position.
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);

  return (
    <StoreFrame header={<Header />} footer={<Footer />}><Outlet /></StoreFrame>
  );
};
