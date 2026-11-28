import Hero from "./components/hero";
import Navbar from "./components/navbar";
import MenuSection from "./components/menuSection";

import "./styles/style.css";

function App() {
    return (
        <>
            <Navbar imageLogo="public\images\NANAKOE Surabaya Cafe Badge 1.png" />
            <Hero />
            <MenuSection />
        </>
    );
}

export default App;