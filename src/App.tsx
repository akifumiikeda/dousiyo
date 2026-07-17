import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { Home } from './pages/Home'
import { PatientList } from './pages/PatientList'
import { PatientDetail } from './pages/PatientDetail'
import { AddPatient } from './pages/AddPatient'
import { MonthlyList } from './pages/MonthlyList'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/patients" element={<PatientList />} />
        <Route path="/patients/:id" element={<PatientDetail />} />
        <Route path="/add" element={<AddPatient />} />
        <Route path="/monthly" element={<MonthlyList />} />
      </Routes>
    </BrowserRouter>
  )
}
