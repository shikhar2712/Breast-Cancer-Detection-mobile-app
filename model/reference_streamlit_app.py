import config as cfg
import joblib
import numpy as np
import streamlit as st
from config import doctor_search
import time
import base64
from logo import display_permanent_logo

def display_logo():
    display_permanent_logo()
    col1, col2, col3 = st.columns([2.5, 4.25, 1.25])
    with col2:
        st.image("assets/amity_logo.png")
    

def display_header():
    text = "AI Based Breast Cancer Detection"
    st.markdown(
        f"<h3 style='text-align: center; color: black; font-size: 30px; margin-bottom: 5px;'>{text}</h3>",
        unsafe_allow_html=True,
        )

def architecture():
    st.image("assets/BreastCare AI/a.png")
    st.markdown(
        "<p style='text-align: center; color: black; font-weight: bold;'>Proposed AI-Based Model Architecture for Breast Cancer Diagnosis</p>",
        unsafe_allow_html=True
        )

def flowchart():
    
    st.image("assets/BreastCare AI/fd.png")
    st.markdown(
        "<p style='text-align: center; color: black; font-weight: bold;'>Workflow of the Breast Cancer Detection System</p>",
        unsafe_allow_html=True
        )    
def breastcancer_app():

    st.markdown("""
    <style>
    /* BUTTON STYLING */
        div.stButton > button {
            background: linear-gradient(135deg, #090933 0%, #575799 100%);
            color: white !important;
            border-radius: 8px !important;
            border: none !important;
            padding: 10px 20px !important;
            font-weight: 600 !important;
            text-transform: uppercase;
            font-size: 0.8rem !important;
            justify-content: center;
            transition: all 0.3s ease;
        }
        div.stButton > button:hover {
            transform: translateY(-2px);
            box-shadow: 0 6px 12px rgba(59, 130, 246, 0.3);
            background: linear-gradient(135deg, #575799 0%, #090933 100%);
        }

    </style>
    """, unsafe_allow_html=True)
    if 'active_tab' not in st.session_state:
        st.session_state.active_tab = "🏠 Home"  # Set Prediction as default
    
    tabs=["🏠 Home", "🩺 Prediction", "ℹ️ About"]

    # We find the index of the current state to keep the radio in sync
    current_index = tabs.index(st.session_state.active_tab)

    selected_tab = st.radio(
        "Navigation", 
        tabs, 
        index=current_index,
        horizontal=True,
        label_visibility="collapsed"
    )

    # Update state if user clicks the radio manually
    st.session_state.active_tab = selected_tab
    
    if selected_tab == "🏠 Home":
        st.markdown(
                """
                <div style='text-align: left;'>
                    <h1 style='color: #2c3e50; margin-bottom: 0;'>⚕️ Breast Cancer Detection</h1>
                    <h3 style='color: #7f8c8d; font-weight: 300; margin-top: 10px;'></h3>
                </div>
                """,
                unsafe_allow_html=True
            )
        flowchart()

        st.markdown("### System Overview")
        st.markdown("""
        <div style="text-align: justify;">
            Breast cancer continues to be a significant contributor to female mortality on a global scale, with its impact worsened by insufficient awareness, limited access to screening, and suboptimal treatment resources. Early and precise diagnosis is vital for improving survival outcomes and optimizing treatment strategies. This research focuses on the development of a novel artificial intelligence (AI) model aimed at predicting breast cancer and its histopathological grades. By integrating diverse biomarkers and patient age, the model seeks to enhance diagnostic precision and improve prognostic assessments, potentially contributing to more effective clinical decision-making.      
            </div>
            </br>
            """,
    unsafe_allow_html=True)
        
# Clinical Context
        st.markdown("### Clinical Relevance & Workflow")
        
        c1, c2, c3 = st.columns(3)
        with c1:
            st.success("**Precision Grading**")
            st.write("Automates histopathological assessment to determine cancer severity and growth patterns.")
        with c2:
            st.info("**Integrative Analysis**")
            st.write("Synthesizes patient age and diverse biomarkers to refine diagnostic and prognostic accuracy.")
        with c3:
            st.warning("**Clinical Decision Support**")
            st.write("Assists oncologists in tailoring treatment strategies based on AI-predicted risk profiles.")
        
        st.markdown("<br><br>", unsafe_allow_html=True)
        col1, col2, col3 = st.columns(3)
        with col2:
            c1, c2, c3 = st.columns(3)
            with c2:
                if st.button("Launch"):
                    st.session_state.active_tab = "🩺 Prediction"
                    st.rerun()
        
        st.caption(
            "⚠️ **Medical Disclaimer:** This tool is intended for research and clinical decision support only. "
            "Final diagnosis and treatment planning must be confirmed by a qualified medical professional."
        )
    
    elif selected_tab == "🩺 Prediction":
        
        st.markdown(
        "<h4 style='text-align: left; color: black;'>Choose below options according to the report to know the patient's status</h4>",
        unsafe_allow_html=True,
    )
        model = joblib.load(cfg.BREAST_CANCER_MODEL)

        user_name = st.text_input(label="Enter Your Name")
        user_location = st.text_input(label="Enter Your Location")
    
        Age = st.slider("Age", min_value=1, max_value=110)
        Beta_HCG = st.slider("Beta_HCG (in mg/dL)", min_value=0.1, max_value=500.0)
        AFP = st.slider("AFP (in mg/dL)", min_value=0.1, max_value=500.0)
        PD_L1 = st.slider("PD-L1 (in mg/L)", min_value=0.1, max_value=300.0)
    
        inp_array = np.array([[Age, Beta_HCG, AFP, PD_L1]])

        if st.button("Predict"):
            breast_disease_prob = model.predict(inp_array)[0]

            st.markdown("<h3 style='color: red;'>Generated by AI Model:</h3>", unsafe_allow_html=True)

            if breast_disease_prob == 1:
                st.subheader(f"Dear {user_name}, You have chances of having Grade-I breast cancer disease 😔")
            elif breast_disease_prob == 2:
                st.subheader(f"Dear {user_name}, You have chances of having Grade-II breast cancer disease 😔")
            elif breast_disease_prob == 3:
                st.subheader(f"Dear {user_name}, You have chances of having Grade-III breast cancer disease 😔")
            elif breast_disease_prob == 4:
                st.subheader(f"Dear {user_name}, You have chances of having Grade-IV breast cancer disease 😔")
            elif breast_disease_prob == 0:
                st.subheader(f"Dear {user_name}, You don't have any chances of having breast cancer disease 😄")
            
            
            st.markdown("---")
            st.error("If you are a patient, consult with one of the following doctors immediately")
            st.subheader("Specialists 👨‍⚕")
            st.write("Click on the specialists to get the specialists nearest to your location 📍")
        
            pcp = doctor_search("Primary Care Provider")
            onc = doctor_search("Radiation Oncologist")
            st.markdown(f"- [Primary Care Doctor]({pcp}) 👨‍⚕")
            st.markdown(f"- [Medical Oncologist]({onc}) 👨‍⚕")
            st.markdown("---")
        if st.button("READ MORE"):
            st.session_state.active_tab = "ℹ️ About"
            st.rerun()


    elif selected_tab == "ℹ️ About":
        

        st.markdown(
        """<div style="text-align: justify;">
        <h2>Abstract</h2>
    
<h4>Background</h4>
Breast cancer remains a leading cause of female mortality worldwide, exacerbated by limited awareness, inadequate screening resources, and treatment options. Accurate and early diagnosis is crucial for improving survival rates and effective treatment.
</br>
<h4>Objectives</h4>
This study aims to develop an innovative artificial intelligence (AI) based model for predicting breast cancer and its various histopathological grades by integrating multiple biomarkers and subject age, thereby enhancing diagnostic accuracy and prognostication.
</br>
<h4>Methods</h4>
A novel ensemble-based machine learning (ML) framework has been introduced that integrates three distinct biomarkers beta human chorionic gonadotropin (β-hCG), Programmed Cell Death Ligand 1 (PD-L1), and alpha-fetoprotein (AFP)—alongside subject age. Hyperparameter optimization was performed using the Particle Swarm Optimization (PSO) algorithm, and minority oversampling techniques were employed to mitigate overfitting. The model's performance was validated through rigorous five fold cross-validation.
        </div>
        """,
        unsafe_allow_html=True,
        )
        st.markdown("---")
        st.markdown("""<div style="text-align: justify;"><h2>Reference</h2></div>""", unsafe_allow_html=True)
    
        url = "https://doi.org/10.1016/j.cmpb.2024.108349"
        st.info("Rakesh Chandra Joshi, P. Srivastava, R. Mishra, R. Burget, and M. K. Dutta, “Biomarker profiling and integrating heterogeneous models for enhanced multi-grade breast cancer prognostication,” Computer Methods and Programs in Biomedicine, vol. 255, p. 108349, Oct. 2024, doi: 10.1016/j.cmpb.2024.108349")
        st.link_button("View Full Paper", url)
    


if __name__ == "__main__":
    st.set_page_config(
        page_title="ACAI, Amity - Breast Cancer Disease Prediction",
        page_icon="🏥",
         layout="wide"
    )

    display_logo()
    display_header()
    breastcancer_app()
