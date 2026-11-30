// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '../src/App';

describe('MedTrack UI full navigation, redesigned landing, PIN, and export flows', () => {
  it('verifies redesigned Landing (Riya sample, interactive lab demo, FAQ, Restore modal, Name + 4-digit PIN) -> Onboarding -> App tabs', async () => {
    localStorage.clear();
    render(<App />);

    // 1. Redesigned Landing Page hero & sample card
    expect(
      await screen.findByText(/before you skip them\./i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Riya • 1st Year MBBS/i)).toBeInTheDocument();
    expect(
      screen.getByText(/You can skip 3 more Anatomy classes safely/i)
    ).toBeInTheDocument();

    // 2. Auto-shuffling interactive demo ("What if I skip tomorrow's Physiology lab?")
    expect(screen.getByText('78.9%')).toBeInTheDocument();
    fireEvent.click(screen.getByText(/Skip tomorrow's lab/i));
    expect(screen.getByText('73.7%')).toBeInTheDocument();
    fireEvent.click(screen.getByText(/Attend tomorrow's lab/i));
    expect(screen.getByText('78.9%')).toBeInTheDocument();

    // 3. No admin or Google Sheet marketing on Landing Page; removed FAQ/CTA sections stay absent
    expect(screen.queryByText(/admin/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Google Sheet/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Common questions/i)).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Ready to set up your timetable\?/i)
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/Your attendance stays on your own device/i)
    ).toBeInTheDocument();

    // 3b. Restore modal uses "Restore" wording without "Google Sheet"
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));
    expect(
      screen.getByText(/or restore with Name & PIN/i)
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Google Sheet/i)
    ).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'Close restore options' })
    );

    // 4. Restore modal check
    fireEvent.click(screen.getByText(/I already have a backup/i));
    expect(
      await screen.findByText(/Restore your attendance/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Restore JSON Backup File/i)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Close restore options'));

    // 5. Start CTA -> Name + 4-digit PIN modal -> Onboarding
    fireEvent.click(screen.getAllByText(/Start in 30 seconds/i)[0]);
    expect(
      await screen.findByText(/Enter your Name & Create a 4-Digit PIN/i)
    ).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/Aarav Sharma/i), {
      target: { value: 'Aarav Sharma' },
    });
    fireEvent.change(screen.getByPlaceholderText(/4 digits/i), {
      target: { value: '4821' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Continue to Timetable/i })
    );
    expect(
      screen.queryByText(/2–3 Month Data/i)
    ).not.toBeInTheDocument();

    // 6. Onboarding Step 1 -> 2 -> 3 -> Launch (no Restore Backup button or long Next text)
    expect(
      await screen.findByText(/Welcome, Aarav Sharma/i)
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Restore Backup/i)
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Next: Verify Weekly Timetable/i)
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Next$/i }));
    expect(
      await screen.findByText(/Weekly Timetable \(Mon–Sat\)/i)
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Next: Enter Past 2–3 Months Data/i)
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Next$/i }));
    expect(
      await screen.findByText(/Seed Your Current Attendance/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByText(/Launch MedTrack/i));

    await waitFor(() => {
      expect(screen.getByText(/MedTrack • Aarav Sharma/i)).toBeInTheDocument();
    });

    // Global header Light/Dark Claymorphism theme toggle
    const toLightBtn = screen.getByRole('button', {
      name: /Switch to light theme/i,
    });
    fireEvent.click(toLightBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    const toDarkBtn = screen.getByRole('button', {
      name: /Switch to dark theme/i,
    });
    fireEvent.click(toDarkBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    // 7. Status, Leave, Calendar, Setup tabs unchanged
    fireEvent.click(screen.getByText('Status'));
    expect(await screen.findByText(/Theory Overall/i)).toBeInTheDocument();
    expect(screen.getByText(/Share PDF/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText('Leave'));
    expect(
      await screen.findByText(/Leave & Bunk Simulator/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByText('Calendar'));
    expect(await screen.findByText(/All Present/i)).toBeInTheDocument();

    expect(screen.queryByText(/^Synced$/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Setup'));
    fireEvent.click(screen.getByText('Rules & Data'));
    expect(
      await screen.findByText(/Calculation & Display Rules/i)
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Google Sheet Sync \(Offline Queue\)/i)
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Admin Sheet Setup/i)
    ).not.toBeInTheDocument();
  }, 30000);
});
