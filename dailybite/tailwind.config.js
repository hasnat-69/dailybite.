export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: { extend: { colors: {
    healthy: { DEFAULT: '#2F855A', soft: '#E6F4EA' },
    unhealthy: { DEFAULT: '#DC6262', soft: '#FCE8E8' },
    canvas: '#F8FAF7', ink: '#25332A'
  } } }
};
