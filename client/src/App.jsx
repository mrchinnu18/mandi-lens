import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import MainLayout from './layouts/MainLayout';

import DashboardPage from './pages/DashboardPage';
import MandisCalculatorPage from './pages/MandisCalculatorPage';
import FarmerGroupsPage from './pages/FarmerGroupsPage';
import LiveBiddingPage from './pages/LiveBiddingPage';
import TradeTrackerPage from './pages/TradeTrackerPage';
import GradingGuidePage from './pages/GradingGuidePage';
import RemindersPage from './pages/RemindersPage';
import ImpactDashboardPage from './pages/ImpactDashboardPage';
import StoragePage from './pages/StoragePage';

export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <MainLayout>
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/mandis" element={<MandisCalculatorPage />} />
            <Route path="/groups" element={<FarmerGroupsPage />} />
            <Route path="/bidding" element={<LiveBiddingPage />} />
            <Route path="/orders" element={<TradeTrackerPage />} />
            <Route path="/grading" element={<GradingGuidePage />} />
            <Route path="/reminders" element={<RemindersPage />} />
            <Route path="/impact" element={<ImpactDashboardPage />} />
            <Route path="/storage" element={<StoragePage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </MainLayout>
      </AppProvider>
    </BrowserRouter>
  );
}
