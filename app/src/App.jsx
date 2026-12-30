import React from 'react';
import Navbar from './components/Navbar';
import ArmLabHero from './robotics/ArmLabHero';
import AlgoWorkbench from './simulations/AlgoWorkbench';
import ResearchSection from './components/ResearchSection';
import ResumeSection from './components/ResumeSection';
import ContactFooter from './components/ContactFooter';

export default function App() {
  return (
    <>
      <Navbar />
      <main>
        <ArmLabHero />
        <AlgoWorkbench />
        <ResearchSection />
        <ResumeSection />
      </main>
      <ContactFooter />
    </>
  );
}
