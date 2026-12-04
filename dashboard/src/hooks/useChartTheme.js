import { useTheme } from '../contexts/ThemeContext';

export function useChartTheme() {
    const { currentTheme } = useTheme();
    const isLight = currentTheme === 'light';

    return {
        mode: isLight ? 'light' : 'dark',
        primaryColor: isLight ? '#18181b' : '#e4e4e7',
        labelColor: isLight ? '#64748b' : '#a1a1aa',
        gridColor: isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.1)',
        tooltipTheme: isLight ? 'light' : 'dark',
        strokeColor: isLight ? '#1e293b' : '#09090b',
    };
}
