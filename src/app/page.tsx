"use client";

import { Header } from "@/components/header";
import { CalendarView } from "@/components/calendar-view";
import { ProductTour } from "@/components/product-tour";

export default function DashboardPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 container mx-auto px-3 sm:px-4 py-4 sm:py-6">
        <div className="mb-4 sm:mb-6">
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-muted-foreground">View and manage weekly WFH schedules</p>
        </div>
        <CalendarView />
        <ProductTour />
      </main>
    </div>
  );
}
