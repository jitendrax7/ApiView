import { createContext, useContext, useEffect, useState } from 'react';

const ThemeContext = createContext();

export function useTheme() {
    const context = useContext(ThemeContext);
    if (!context) {
        throw new Error('useTheme must be used within a ThemeProvider');
    }
    return context;
}

const themes = {
    black: {
        name: 'Black',
        description: 'Sleek obsidian black theme with subtle glass surfaces',
        class: 'theme-black',
    },
    light: {
        name: 'Light',
        description: 'Clean white theme for better readability',
        class: 'theme-light',
    },
};

export function ThemeProvider({ children }) {
    const [currentTheme, setCurrentTheme] = useState(() => {
        if (typeof window !== 'undefined') {
            const savedTheme = localStorage.getItem('app-theme');
            if (savedTheme === 'purple') return 'black';
            return savedTheme && themes[savedTheme] ? savedTheme : 'black';
        }
        return 'black';
    });

    useEffect(() => {
        const root = document.documentElement;

        root.classList.remove('theme-purple');
        Object.values(themes).forEach((theme) => {
            root.classList.remove(theme.class);
        });

        root.classList.add(themes[currentTheme].class);
        localStorage.setItem('app-theme', currentTheme);
    }, [currentTheme]);

    const switchTheme = (themeName) => {
        if (themes[themeName]) {
            setCurrentTheme(themeName);
        }
    };

    const value = {
        currentTheme,
        themes,
        switchTheme,
        theme: themes[currentTheme],
    };

    return (
        <ThemeContext.Provider value={value}>
            {children}
        </ThemeContext.Provider>
    );
}
